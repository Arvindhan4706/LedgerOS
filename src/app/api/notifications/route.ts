import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

export async function GET(req: Request) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return jsonError("Unauthorized", 401);
    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId") || ctx.activeBusiness?.id;
    const db = getDb();

    const [notifs, emails] = await Promise.all([
      db
        .select()
        .from(schema.notifications)
        .where(eq(schema.notifications.userId, ctx.user.id))
        .orderBy(desc(schema.notifications.createdAt))
        .limit(50),
      businessId
        ? db
            .select()
            .from(schema.emailLogs)
            .where(eq(schema.emailLogs.businessId, businessId))
            .orderBy(desc(schema.emailLogs.createdAt))
            .limit(50)
        : Promise.resolve([]),
    ]);

    return jsonOk({ notifications: notifs, emailLogs: emails });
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
