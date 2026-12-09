import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getAuthContext, requireBusinessAccess } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

export async function GET(req: Request) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return jsonError("Unauthorized", 401);
    const url = new URL(req.url);
    const requestedBusinessId = url.searchParams.get("businessId");
    const db = getDb();

    let emailLogs: (typeof schema.emailLogs.$inferSelect)[] = [];
    if (ctx.user.role === "owner") {
      const targetBusinessId = requestedBusinessId || ctx.activeBusiness?.id;
      if (targetBusinessId) {
        await requireBusinessAccess(targetBusinessId, { userId: ctx.user.id, db });
        emailLogs = await db
          .select()
          .from(schema.emailLogs)
          .where(eq(schema.emailLogs.businessId, targetBusinessId))
          .orderBy(desc(schema.emailLogs.createdAt))
          .limit(50);
      }
    }

    const notifs = await db
      .select()
      .from(schema.notifications)
      .where(eq(schema.notifications.userId, ctx.user.id))
      .orderBy(desc(schema.notifications.createdAt))
      .limit(50);

    return jsonOk({ notifications: notifs, emailLogs });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return jsonError("Unauthorized", 401);
    const body = (await req.json()) as { id?: string; markAllRead?: boolean };
    const db = getDb();

    if (body.markAllRead) {
      await db
        .update(schema.notifications)
        .set({ isRead: true })
        .where(eq(schema.notifications.userId, ctx.user.id));
    } else if (body.id) {
      await db
        .update(schema.notifications)
        .set({ isRead: true })
        .where(
          and(eq(schema.notifications.id, body.id), eq(schema.notifications.userId, ctx.user.id))
        );
    }

    return jsonOk({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
