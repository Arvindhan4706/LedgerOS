import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import {
  getAuthContext,
  requireBusinessAccess,
  requireClientPortalAccess,
} from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";
import {
  STATUS_LABEL,
  TASK_PRIORITIES,
  TASK_STATUSES,
  tasksWithComments,
} from "@/lib/client-tasks";

/**
 * GET /api/client-tasks/[id]?businessId=…
 *  - owner: any task of their business
 *  - client: only their own tasks (portal session)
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

    if (ctx.user.role === "client") {
      const { client } = await requireClientPortalAccess({ userId: ctx.user.id, db });
      const tasks = await tasksWithComments(
        db,
        and(eq(schema.clientTasks.id, id), eq(schema.clientTasks.clientId, client.id))
      );
      if (!tasks.length) return jsonError("Task not found", 404);
      return jsonOk({ task: tasks[0] });
    }

    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId") || ctx.activeBusiness?.id;
    if (!businessId) return jsonError("businessId is required", 400);
    await requireBusinessAccess(businessId, { userId: ctx.user.id, db });

    const tasks = await tasksWithComments(
      db,
      and(eq(schema.clientTasks.id, id), eq(schema.clientTasks.businessId, businessId))
    );
    if (!tasks.length) return jsonError("Task not found", 404);
    return jsonOk({ task: tasks[0] });
  } catch (err) {
    return handleApiError(err);
  }
}

const patchSchema = z.object({
  businessId: z.string().uuid(),
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(4000).nullable().optional(),
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  dueDate: z.string().nullable().optional(),
  sortOrder: z.number().int().optional(),
});

/** PATCH /api/client-tasks/[id] — owner edits a task (and notifies the client). */
export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const input = patchSchema.parse(body);
    const db = await ensureDbReady();
    const { business } = await requireBusinessAccess(input.businessId, { db });

    const [existing] = await db
      .select()
      .from(schema.clientTasks)
      .where(
        and(
          eq(schema.clientTasks.id, id),
          eq(schema.clientTasks.businessId, business.id)
        )
      )
      .limit(1);
    if (!existing) return jsonError("Task not found", 404);

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (input.title !== undefined) updates.title = input.title.trim();
    if (input.description !== undefined) updates.description = input.description?.trim() || null;
    if (input.status !== undefined) updates.status = input.status;
    if (input.priority !== undefined) updates.priority = input.priority;
    if (input.dueDate !== undefined) updates.dueDate = input.dueDate ? new Date(input.dueDate) : null;
    if (input.sortOrder !== undefined) updates.sortOrder = input.sortOrder;

    const [updated] = await db
      .update(schema.clientTasks)
      .set(updates)
      .where(eq(schema.clientTasks.id, id))
      .returning();

    const statusChanged = input.status !== undefined && input.status !== existing.status;
    if (statusChanged) {
      const [clientUser] = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.clientId, existing.clientId))
        .limit(1);
      if (clientUser) {
        await db.insert(schema.notifications).values({
          userId: clientUser.id,
          businessId: business.id,
          type: "task_update",
          title: `Task is now ${STATUS_LABEL[input.status!] || input.status}`,
          message: existing.title,
          linkUrl: "/client/tasks",
        });
      }
    }

    return jsonOk({ task: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

/** DELETE /api/client-tasks/[id] — owner deletes a task (comments cascade). */
export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId");
    if (!businessId) return jsonError("businessId is required", 400);

    const db = await ensureDbReady();
    const { business } = await requireBusinessAccess(businessId, { db });

    const [existing] = await db
      .select()
      .from(schema.clientTasks)
      .where(
        and(
          eq(schema.clientTasks.id, id),
          eq(schema.clientTasks.businessId, business.id)
        )
      )
      .limit(1);
    if (!existing) return jsonError("Task not found", 404);

    await db.delete(schema.clientTasks).where(eq(schema.clientTasks.id, id));
    return jsonOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
