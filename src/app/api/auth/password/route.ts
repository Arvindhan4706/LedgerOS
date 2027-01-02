import { z } from "zod";
import { and, eq, gt, isNull, ne } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { SYSTEM_CONFIG } from "@/lib/config";
import { generateToken, hashPassword, hashToken, verifyPassword } from "@/lib/crypto";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";
import { isSmtpConfigured, sendEmail } from "@/lib/email";

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("request_reset"), email: z.string().email() }),
  z.object({
    action: z.literal("reset"),
    token: z.string().min(10),
    newPassword: z.string().min(SYSTEM_CONFIG.security.passwordMinLength).max(128),
  }),
  z.object({
    action: z.literal("change"),
    currentPassword: z.string().min(1),
    newPassword: z.string().min(SYSTEM_CONFIG.security.passwordMinLength).max(128),
  }),
]);

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = actionSchema.parse(body);
    const db = await ensureDbReady();
    const now = new Date();

    if (input.action === "request_reset") {
      const email = input.email.trim().toLowerCase();
      const smtpReady = isSmtpConfigured();
      let emailStatus: "delivered" | "not_configured" | "failed" = smtpReady
        ? "delivered"
        : "not_configured";

      const [user] = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.email, email))
        .limit(1);

      if (user) {
        const rawToken = generateToken(32);
        await db.insert(schema.verificationTokens).values({
          userId: user.id,
          tokenType: "password_reset",
          tokenHash: hashToken(rawToken),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        });
        const reqOrigin = (() => {
          try {
            return new URL(req.url).origin;
          } catch {
            return "http://localhost:3000";
          }
        })();
        const appUrl = (process.env.NEXT_PUBLIC_APP_URL || reqOrigin).replace(/\/$/, "");
        const resetUrl = `${appUrl}/reset-password?token=${rawToken}`;
        const sendRes = await sendEmail(
          {
            to: email,
            subject: "Reset your LedgerOS password",
            html: `<p>You requested a password reset for your LedgerOS account.</p><p><a href="${resetUrl}">Click here to reset your password</a></p><p>This link expires in 1 hour. If you did not request this, you can safely ignore this email.</p>`,
            text: `Reset your LedgerOS password: ${resetUrl} (expires in 1 hour)`,
          },
          db
        );
        emailStatus = sendRes.status;
      }

      return jsonOk({ ok: true, emailStatus });
    }

    if (input.action === "reset") {
      const tokenHash = hashToken(input.token);
      const [record] = await db
        .select()
        .from(schema.verificationTokens)
        .where(
          and(
            eq(schema.verificationTokens.tokenHash, tokenHash),
            eq(schema.verificationTokens.tokenType, "password_reset"),
            isNull(schema.verificationTokens.consumedAt),
            gt(schema.verificationTokens.expiresAt, now)
          )
        )
        .limit(1);

      if (!record) return jsonError("Invalid or expired reset token", 400);

      const passwordHash = await hashPassword(input.newPassword);
      await db.transaction(async (tx) => {
        await tx
          .update(schema.verificationTokens)
          .set({ consumedAt: now })
          .where(eq(schema.verificationTokens.id, record.id));
        await tx
          .update(schema.users)
          .set({ passwordHash, updatedAt: now })
          .where(eq(schema.users.id, record.userId));
        await tx
          .update(schema.sessions)
          .set({ revokedAt: now })
          .where(eq(schema.sessions.userId, record.userId));
      });
      return jsonOk({ ok: true });
    }

    const ctx = await getAuthContext(db);
    if (!ctx) return jsonError("Unauthorized", 401);
    if (!ctx.user.passwordHash) return jsonError("Password login is not enabled", 400);

    const valid = await verifyPassword(input.currentPassword, ctx.user.passwordHash);
    if (!valid) return jsonError("Current password is incorrect", 400);

    if (input.currentPassword === input.newPassword) {
      return jsonError("New password must be different from your current password", 400);
    }

    const passwordHash = await hashPassword(input.newPassword);
    await db.transaction(async (tx) => {
      await tx
        .update(schema.users)
        .set({ passwordHash, updatedAt: now })
        .where(eq(schema.users.id, ctx.user.id));
      // Revoke all other sessions while keeping the current session signed in
      await tx
        .update(schema.sessions)
        .set({ revokedAt: now })
        .where(
          and(
            eq(schema.sessions.userId, ctx.user.id),
            ne(schema.sessions.id, ctx.session.id),
            isNull(schema.sessions.revokedAt)
          )
        );
    });

    return jsonOk({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
