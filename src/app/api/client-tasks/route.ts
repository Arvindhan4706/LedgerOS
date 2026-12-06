import { z } from "zod";
import { and, eq, type SQL } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import {
  getAuthContext,
  requireBusinessAccess,
  requireClientPortalAccess,
} from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  tasksWithComments,
} from "@/lib/client-tasks";

/**
 * GET /api/client-tasks
 *  - owner:   ?businessId=&clientId=  (clientId optional → all clients' tasks)
 *  - client:  their own tasks (portal session)
 */
export async function GET(req: Request) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return jsonError("Unauthorized", 401);
    const db = await ensureDbReady();

    if (ctx.user.role === "client") {
      const { client } = await requireClientPortalAccess({ userId: ctx.user.id, db });
      const tasks = await tasksWithComments(
        db,
        eq(schema.clientTasks.clientId, client.id)
      );
      return jsonOk({ tasks });
    }

    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId") || ctx.activeBusiness?.id;
    const clientId = url.searchParams.get("clientId");
    if (!businessId) return jsonError("businessId is required", 400);

    await requireBusinessAccess(businessId, { userId: ctx.user.id, db });

    const conditions: SQL<unknown>[] = [eq(schema.clientTasks.businessId, businessId)];
    if (clientId) conditions.push(eq(schema.clientTasks.clientId, clientId));

    const tasks = await tasksWithComments(db, and(...conditions));
    return jsonOk({ tasks });
  } catch (err) {
    return handleApiError(err);
  }
}

const createSchema = z.object({
  businessId: z.string().uuid(),
  clientId: z.string().uuid(),
  title: z.string().min(1).max(200),
  description: z.string().max(4000).optional(),
  status: z.enum(TASK_STATUSES).default("todo"),
  priority: z.enum(TASK_PRIORITIES).default("medium"),
  dueDate: z.string().nullable().optional(),
});

/** POST /api/client-tasks — owner creates a task for a client. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = createSchema.parse(body);
    const db = await ensureDbReady();
    const { user, business } = await requireBusinessAccess(input.businessId, { db });

    const [client] = await db
      .select()
      .from(schema.clients)
      .where(
        and(
          eq(schema.clients.id, input.clientId),
          eq(schema.clients.businessId, business.id)
        )
      )
      .limit(1);
    if (!client) return jsonError("Client not found", 404);

    const [created] = await db
      .insert(schema.clientTasks)
      .values({
        businessId: business.id,
        clientId: client.id,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        status: input.status,
        priority: input.priority,
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
        createdBy: user.id,
      })
      .returning();

    // Notify the client's portal user, if they have one.
    const [clientUser] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.clientId, client.id))
      .limit(1);
    if (clientUser) {
      await db.insert(schema.notifications).values({
        userId: clientUser.id,
        businessId: business.id,
        type: "task_created",
        title: "New task from " + business.name,
        message: input.title.trim(),
        linkUrl: "/client/tasks",
      });
    }

    return jsonOk({ task: { ...created, comments: [] } }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
