import { z } from "zod";
import { eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { verifyPassword, hashPassword } from "@/lib/crypto";
import {
  checkLoginRateLimit,
  createSession,
  getRequestMeta,
  recordLoginAttempt,
  setSessionCookies,
} from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  rememberMe: z.boolean().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = loginSchema.parse(body);
    const db = await ensureDbReady();
    const email = input.email.trim().toLowerCase();
    const { ipAddress } = await getRequestMeta();

    const rate = await checkLoginRateLimit(email, ipAddress, db);
    if (!rate.allowed) {
      return jsonError("Too many failed login attempts. Please wait 15 minutes.", 429);
    }

    let [user] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, email))
      .limit(1);

    const envOwnerEmail = process.env.OWNER_EMAIL?.trim().toLowerCase();
    const envOwnerPassword = process.env.OWNER_PASSWORD;
    if (!user && envOwnerEmail && envOwnerPassword && email === envOwnerEmail) {
      const [existingOwner] = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(eq(schema.users.role, "owner"))
        .limit(1);
      if (!existingOwner) {
        const passwordHash = await hashPassword(envOwnerPassword);
        const [created] = await db
          .insert(schema.users)
          .values({
            email: envOwnerEmail,
            passwordHash,
            fullName: process.env.OWNER_NAME?.trim() || "Owner",
            role: "owner",
          })
          .returning();
        user = created;
      }
    }

    if (!user || !user.passwordHash) {
      await recordLoginAttempt(email, ipAddress, false, db);
      return jsonError("Invalid email or password", 401);
    }

    const valid = await verifyPassword(input.password, user.passwordHash);
    if (!valid) {
      await recordLoginAttempt(email, ipAddress, false, db);
      return jsonError("Invalid email or password", 401);
    }

    await recordLoginAttempt(email, ipAddress, true, db);

    if (user.role === "client" && user.clientId) {
      const [clientRow] = await db
        .select()
        .from(schema.clients)
        .where(eq(schema.clients.id, user.clientId))
        .limit(1);
      if (!clientRow || clientRow.status === "pending_approval" || !clientRow.portalEnabled) {
        return jsonError("Your account is pending approval by the studio owner.", 403);
      }
    }

    const session = await createSession(user.id, {
      rememberMe: input.rememberMe,
      db,
    });
    await setSessionCookies(session.token, session.expiresAt);

    return jsonOk({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        onboardingCompleted: user.role === "owner" ? Boolean(user.onboardingCompletedAt) : true,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
