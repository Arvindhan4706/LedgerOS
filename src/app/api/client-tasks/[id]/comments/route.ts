import { z } from "zod";
import { asc, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import {
  getAuthContext,
  requireBusinessAccess,
  requireClientPortalAccess,
} from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

/**
 * GET /api/client-tasks/[id]/comments — the task's comment thread.
 * Access follows the same rules as the task itself (owner or the client).
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await getAuthContext();
    if (!ctx) return jsonError("Unauthorized", 401);
    const db = await ensureDbReady();

    const [task] = await db
      .select()
      .from(schema.clientTasks)
      .where(eq(schema.clientTasks.id, id))
      .limit(1);
    if (!task) return jsonError("Task not found", 404);

    if (ctx.user.role === "client") {
      const { client } = await requireClientPortalAccess({ userId: ctx.user.id, db });
      if (task.clientId !== client.id) return jsonError("Task not found", 404);
    } else {
      const url = new URL(req.url);
      const businessId = url.searchParams.get("businessId") || ctx.activeBusiness?.id;
      if (!businessId) return jsonError("businessId is required", 400);
      await requireBusinessAccess(businessId, { userId: ctx.user.id, db });
      if (task.businessId !== businessId) return jsonError("Task not found", 404);
    }

    const comments = await db
      .select()
      .from(schema.clientTaskComments)
      .where(eq(schema.clientTaskComments.taskId, id))
      .orderBy(asc(schema.clientTaskComments.createdAt));

    return jsonOk({ comments });
  } catch (err) {
    return handleApiError(err);
  }
}

const commentSchema = z.object({
  body: z.string().min(1).max(4000),
  businessId: z.string().uuid().optional(),
});

/**
 * POST /api/client-tasks/[id]/comments — both roles may comment.
 *  - owner replies / marks changes
 *  - client requests changes or leaves feedback
 * The other party is notified, mirroring the messaging system.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const input = commentSchema.parse(body);
    const ctx = await getAuthContext();
    if (!ctx) return jsonError("Unauthorized", 401);
    const db = await ensureDbReady();

    const [task] = await db
      .select()
      .from(schema.clientTasks)
      .where(eq(schema.clientTasks.id, id))
      .limit(1);
    if (!task) return jsonError("Task not found", 404);

    let authorRole: "owner" | "client";
    let authorName: string;
    let notifyUserId: string | null = null;
    let linkUrl = "/client/tasks";

    if (ctx.user.role === "client") {
      const { client, business } = await requireClientPortalAccess({
        userId: ctx.user.id,
        db,
      });
      if (task.clientId !== client.id) return jsonError("Task not found", 404);

      authorRole = "client";
      authorName = ctx.user.fullName || client.name;
      notifyUserId = business.userId;
      linkUrl = `/app/clients/${client.id}`;
    } else {
      if (!input.businessId) return jsonError("businessId is required", 400);
      const { user, business } = await requireBusinessAccess(input.businessId, {
        userId: ctx.user.id,
        db,
      });
      if (task.businessId !== business.id) return jsonError("Task not found", 404);

      authorRole = "owner";
      authorName = user.fullName || business.name;
      const [clientUser] = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.clientId, task.clientId))
        .limit(1);
      notifyUserId = clientUser?.id ?? null;
    }

    const [created] = await db
      .insert(schema.clientTaskComments)
      .values({
        taskId: task.id,
        clientId: task.clientId,
        authorUserId: ctx.user.id,
        authorRole,
        authorName,
        body: input.body.trim(),
      })
      .returning();

    if (notifyUserId) {
      await db.insert(schema.notifications).values({
        userId: notifyUserId,
        businessId: task.businessId,
        type: "task_comment",
        title:
          authorRole === "client"
            ? `Feedback on "${task.title}"`
            : `Reply on "${task.title}"`,
        message: input.body.trim().slice(0, 140),
        linkUrl,
      });
    }

    return jsonOk({ comment: created }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
