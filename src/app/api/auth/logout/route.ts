import { eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { clearSessionCookies, getAuthContext } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/api";

export async function POST() {
  try {
    const ctx = await getAuthContext();
    if (ctx) {
      const db = await ensureDbReady();
      await db
        .update(schema.sessions)
        .set({ revokedAt: new Date() })
        .where(eq(schema.sessions.id, ctx.session.id));
    }
    await clearSessionCookies();
    return jsonOk({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
