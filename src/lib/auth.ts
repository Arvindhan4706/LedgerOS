import { cookies, headers } from "next/headers";
import { and, eq, gt, isNull } from "drizzle-orm";
import { ensureDbReady, getDb, schema, type AppDatabase } from "@/db";
import { SYSTEM_CONFIG } from "./config";
import { generateToken, hashToken } from "./crypto";

export interface AuthContext {
  user: typeof schema.users.$inferSelect;
  session: typeof schema.sessions.$inferSelect;
  activeBusiness: typeof schema.businesses.$inferSelect | null;
  clientRecord: typeof schema.clients.$inferSelect | null;
}

export async function createSession(
  userId: string,
  opts: {
    rememberMe?: boolean;
    db?: AppDatabase;
  } = {}
): Promise<{ token: string; expiresAt: Date; sessionId: string }> {
  const db = opts.db ?? getDb();
  const token = generateToken(32);
  const tokenHash = hashToken(token);
  const days = opts.rememberMe
    ? SYSTEM_CONFIG.security.rememberMeDurationDays
    : SYSTEM_CONFIG.security.sessionDurationDays;
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  const [created] = await db
    .insert(schema.sessions)
    .values({
      userId,
      tokenHash,
      rememberMe: Boolean(opts.rememberMe),
      expiresAt,
    })
    .returning();

  return { token, expiresAt, sessionId: created!.id };
}

export async function setSessionCookies(token: string, expiresAt: Date) {
  const cookieStore = await cookies();
  const isHttpsProd =
    process.env.NODE_ENV === "production" &&
    (process.env.VERCEL === "1" || Boolean(process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://")));
  const maxAge = Math.max(1, Math.floor((expiresAt.getTime() - Date.now()) / 1000));
  cookieStore.set(SYSTEM_CONFIG.security.sessionCookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsProd,
    path: "/",
    expires: expiresAt,
    maxAge,
  });
}

export async function clearSessionCookies() {
  const cookieStore = await cookies();
  cookieStore.delete(SYSTEM_CONFIG.security.sessionCookieName);
}

export async function getAuthContext(dbOverride?: AppDatabase): Promise<AuthContext | null> {
  const db = dbOverride ?? (await ensureDbReady());
  let token: string | undefined;

  try {
    const cookieStore = await cookies();
    token = cookieStore.get(SYSTEM_CONFIG.security.sessionCookieName)?.value;
  } catch {
    return null;
  }

  if (!token) return null;
  return getAuthContextFromToken(token, db);
}

export async function getAuthContextFromToken(
  token: string,
  dbOverride?: AppDatabase
): Promise<AuthContext | null> {
  const db = dbOverride ?? getDb();
  const tokenHash = hashToken(token);
  const now = new Date();

  const rows = await db
    .select({
      session: schema.sessions,
      user: schema.users,
      ownerBusiness: schema.businesses,
    })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .leftJoin(schema.businesses, eq(schema.businesses.userId, schema.users.id))
    .where(
      and(
        eq(schema.sessions.tokenHash, tokenHash),
        isNull(schema.sessions.revokedAt),
        gt(schema.sessions.expiresAt, now)
      )
    )
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  const { session, user } = row;
  let activeBusiness: typeof schema.businesses.$inferSelect | null = null;
  let clientRecord: typeof schema.clients.$inferSelect | null = null;

  if (user.role === "owner") {
    activeBusiness = row.ownerBusiness ?? null;
  } else if (user.role === "client" && user.clientId) {
    const cliRows = await db
      .select({
        client: schema.clients,
        business: schema.businesses,
      })
      .from(schema.clients)
      .leftJoin(schema.businesses, eq(schema.businesses.id, schema.clients.businessId))
      .where(eq(schema.clients.id, user.clientId))
      .limit(1);
    const cliRow = cliRows[0];
    clientRecord = cliRow?.client ?? null;
    activeBusiness = cliRow?.business ?? null;
  }

  return {
    user,
    session,
    activeBusiness,
    clientRecord,
  };
}

/**
 * Enforces that the caller is the Owner (freelancer) and owns the requested businessId.
 * Clients are ALWAYS rejected with 403.
 */
export async function requireBusinessAccess(
  businessId: string,
  opts?: { userId?: string; db?: AppDatabase }
): Promise<{
  user: typeof schema.users.$inferSelect;
  business: typeof schema.businesses.$inferSelect;
}> {
  const db = opts?.db ?? (await ensureDbReady());
  let user: typeof schema.users.$inferSelect | undefined;
  let cachedBusiness: typeof schema.businesses.$inferSelect | null = null;

  if (!opts?.userId) {
    const ctx = await getAuthContext(db);
    if (!ctx) throw new AuthError("Authentication required", 401);
    user = ctx.user;
    cachedBusiness = ctx.activeBusiness;
  } else {
    const [u] = await db.select().from(schema.users).where(eq(schema.users.id, opts.userId)).limit(1);
    user = u;
  }

  if (!user) throw new AuthError("Authentication required", 401);
  if (user.role !== "owner") {
    throw new AuthError("Forbidden: Owner access required", 403);
  }

  if (cachedBusiness && cachedBusiness.id === businessId && cachedBusiness.userId === user.id) {
    return { user, business: cachedBusiness };
  }

  const [business] = await db
    .select()
    .from(schema.businesses)
    .where(eq(schema.businesses.id, businessId))
    .limit(1);

  if (!business) throw new AuthError("Business not found", 404);
  if (business.userId !== user.id) {
    throw new AuthError("Forbidden: cross-tenant access denied", 403);
  }

  return { user, business };
}

/**
 * Enforces that the caller is an authenticated Client and returns their strictly scoped clientId.
 */
export async function requireClientPortalAccess(opts?: {
  userId?: string;
  db?: AppDatabase;
}): Promise<{
  user: typeof schema.users.$inferSelect;
  client: typeof schema.clients.$inferSelect;
  business: typeof schema.businesses.$inferSelect;
}> {
  const db = opts?.db ?? (await ensureDbReady());
  let user: typeof schema.users.$inferSelect | undefined;

  if (!opts?.userId) {
    const ctx = await getAuthContext(db);
    if (!ctx) throw new AuthError("Authentication required", 401);
    user = ctx.user;
  } else {
    const [u] = await db.select().from(schema.users).where(eq(schema.users.id, opts.userId)).limit(1);
    user = u;
  }

  if (!user) throw new AuthError("Authentication required", 401);
  if (user.role !== "client" || !user.clientId) {
    throw new AuthError("Forbidden: Client portal access required", 403);
  }

  const [client] = await db
    .select()
    .from(schema.clients)
    .where(eq(schema.clients.id, user.clientId))
    .limit(1);

  if (!client || !client.portalEnabled) {
    throw new AuthError("Client portal access is disabled", 403);
  }

  const [business] = await db
    .select()
    .from(schema.businesses)
    .where(eq(schema.businesses.id, client.businessId))
    .limit(1);

  if (!business) throw new AuthError("Workspace not found", 404);

  return { user, client, business };
}

/**
 * Verifies either the Owner of the project's business OR the Client assigned to the project.
 */
export async function requireProjectParticipant(
  projectId: string,
  opts?: { userId?: string; db?: AppDatabase }
): Promise<{
  user: typeof schema.users.$inferSelect;
  project: typeof schema.projects.$inferSelect;
  business: typeof schema.businesses.$inferSelect;
  role: "owner" | "client";
}> {
  const db = opts?.db ?? (await ensureDbReady());
  let user: typeof schema.users.$inferSelect | undefined;

  if (!opts?.userId) {
    const ctx = await getAuthContext(db);
    if (!ctx) throw new AuthError("Authentication required", 401);
    user = ctx.user;
  } else {
    const [u] = await db.select().from(schema.users).where(eq(schema.users.id, opts.userId)).limit(1);
    user = u;
  }

  if (!user) throw new AuthError("Authentication required", 401);

  const [project] = await db
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.id, projectId))
    .limit(1);

  if (!project) throw new AuthError("Project not found", 404);

  const [business] = await db
    .select()
    .from(schema.businesses)
    .where(eq(schema.businesses.id, project.businessId))
    .limit(1);

  if (!business) throw new AuthError("Business not found", 404);

  if (user.role === "owner" && business.userId === user.id) {
    return { user, project, business, role: "owner" };
  }

  if (user.role === "client" && user.clientId === project.clientId) {
    return { user, project, business, role: "client" };
  }

  throw new AuthError("Forbidden: you do not have access to this project", 403);
}

export async function checkLoginRateLimit(
  email: string,
  ipAddress: string,
  dbOverride?: AppDatabase
): Promise<{ allowed: boolean; remaining: number }> {
  const db = dbOverride ?? getDb();
  const windowStart = new Date(
    Date.now() - SYSTEM_CONFIG.security.loginWindowMinutes * 60 * 1000
  );

  const recent = await db
    .select()
    .from(schema.loginAttempts)
    .where(
      and(
        eq(schema.loginAttempts.email, email.toLowerCase()),
        eq(schema.loginAttempts.succeeded, false),
        gt(schema.loginAttempts.createdAt, windowStart)
      )
    );

  const failedCount = recent.length;
  const max = SYSTEM_CONFIG.security.maxLoginAttemptsPerWindow;
  return {
    allowed: failedCount < max,
    remaining: Math.max(0, max - failedCount),
  };
}

export async function recordLoginAttempt(
  email: string,
  ipAddress: string,
  succeeded: boolean,
  dbOverride?: AppDatabase
) {
  const db = dbOverride ?? getDb();
  await db.insert(schema.loginAttempts).values({
    email: email.toLowerCase(),
    ipAddress,
    succeeded,
  });
}

export async function getRequestMeta() {
  try {
    const h = await headers();
    const ip =
      h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "127.0.0.1";
    const ua = h.get("user-agent") || "unknown";
    return { ipAddress: ip, userAgent: ua };
  } catch {
    return { ipAddress: "127.0.0.1", userAgent: "test" };
  }
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}
