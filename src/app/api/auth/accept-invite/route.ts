import { z } from "zod";
import { and, eq, gt, isNull } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { SYSTEM_CONFIG } from "@/lib/config";
import { hashPassword, hashToken } from "@/lib/crypto";
import { createSession, setSessionCookies } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const acceptSchema = z.object({
  token: z.string().min(10),
  password: z.string().min(SYSTEM_CONFIG.security.passwordMinLength).max(128),
  fullName: z.string().min(1).max(200).optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = acceptSchema.parse(body);
    const db = await ensureDbReady();
    const now = new Date();
    const tokenHash = hashToken(input.token);

    const [record] = await db
      .select()
      .from(schema.verificationTokens)
      .where(
        and(
          eq(schema.verificationTokens.tokenHash, tokenHash),
          eq(schema.verificationTokens.tokenType, "client_invite"),
          isNull(schema.verificationTokens.consumedAt),
          gt(schema.verificationTokens.expiresAt, now)
        )
      )
      .limit(1);

    if (!record) return jsonError("Invalid or expired invitation link", 400);

    const passwordHash = await hashPassword(input.password);

    await db.transaction(async (tx) => {
      await tx
        .update(schema.verificationTokens)
        .set({ consumedAt: now })
        .where(eq(schema.verificationTokens.id, record.id));

      await tx
        .update(schema.users)
        .set({
          passwordHash,
          ...(input.fullName ? { fullName: input.fullName.trim() } : {}),
          updatedAt: now,
        })
        .where(eq(schema.users.id, record.userId));
    });

    const session = await createSession(record.userId, { rememberMe: true, db });
    await setSessionCookies(session.token, session.expiresAt);

    return jsonOk({ ok: true, redirectTo: "/client" });
  } catch (err) {
    return handleApiError(err);
  }
}
