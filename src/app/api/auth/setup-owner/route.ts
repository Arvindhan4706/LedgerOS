import { z } from "zod";
import { eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { SYSTEM_CONFIG } from "@/lib/config";
import { hashPassword } from "@/lib/crypto";
import { createSession, setSessionCookies } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const setupSchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(SYSTEM_CONFIG.security.passwordMinLength).max(128),
  fullName: z.string().min(1).max(200),
});

export async function GET() {
  try {
    const db = await ensureDbReady();
    const [existingOwner] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.role, "owner"))
      .limit(1);

    return jsonOk({ ownerConfigured: Boolean(existingOwner) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const db = await ensureDbReady();
    const [existingOwner] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.role, "owner"))
      .limit(1);

    if (existingOwner) {
      return jsonError(
        "Owner account is already configured. Public freelancer registration is disabled.",
        403
      );
    }

    const body = await req.json();
    const input = setupSchema.parse(body);
    const passwordHash = await hashPassword(input.password);

    const [owner] = await db
      .insert(schema.users)
      .values({
        email: input.email.trim().toLowerCase(),
        passwordHash,
        fullName: input.fullName.trim(),
        role: "owner",
      })
      .returning();

    const session = await createSession(owner!.id, { rememberMe: true, db });
    await setSessionCookies(session.token, session.expiresAt);

    return jsonOk(
      {
        user: {
          id: owner!.id,
          email: owner!.email,
          fullName: owner!.fullName,
          role: "owner",
          onboardingCompleted: false,
        },
      },
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
