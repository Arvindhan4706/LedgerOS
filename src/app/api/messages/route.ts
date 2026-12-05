import { z } from "zod";
import { and, asc, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { getAuthContext, requireBusinessAccess } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

export async function GET(req: Request) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return jsonError("Unauthorized", 401);
    const db = await ensureDbReady();

    if (ctx.user.role === "client") {
      if (!ctx.user.clientId) return jsonOk({ messages: [] });
      const rows = await db
        .select()
        .from(schema.messages)
        .where(eq(schema.messages.clientId, ctx.user.clientId))
        .orderBy(asc(schema.messages.createdAt));
      return jsonOk({ messages: rows });
    }

    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId") || ctx.activeBusiness?.id;
    const clientId = url.searchParams.get("clientId");
    if (!businessId) return jsonOk({ messages: [] });

    await requireBusinessAccess(businessId, { userId: ctx.user.id, db });

    const conditions = [eq(schema.messages.businessId, businessId)];
    if (clientId) conditions.push(eq(schema.messages.clientId, clientId));

    const rows = await db
      .select()
      .from(schema.messages)
      .where(and(...conditions))
      .orderBy(asc(schema.messages.createdAt));

    return jsonOk({ messages: rows });
  } catch (err) {
    return handleApiError(err);
  }
}

const msgSchema = z.object({
  clientId: z.string().uuid().optional(),
  projectId: z.string().uuid().nullable().optional(),
  body: z.string().min(1).max(4000),
});

export async function POST(req: Request) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return jsonError("Unauthorized", 401);
    const body = await req.json();
    const input = msgSchema.parse(body);
    const db = await ensureDbReady();

    if (ctx.user.role === "client") {
      if (!ctx.user.clientId || !ctx.activeBusiness) {
        return jsonError("Client account not linked", 403);
      }
      const [created] = await db
        .insert(schema.messages)
        .values({
          businessId: ctx.activeBusiness.id,
          clientId: ctx.user.clientId,
          projectId: input.projectId || null,
          senderUserId: ctx.user.id,
          senderRole: "client",
          body: input.body.trim(),
        })
        .returning();

      await db.insert(schema.notifications).values({
        userId: ctx.activeBusiness.userId,
        businessId: ctx.activeBusiness.id,
        type: "client_message",
        title: `New message from ${ctx.clientRecord?.name || ctx.user.fullName}`,
        message: input.body.trim().slice(0, 140),
        linkUrl: "/app/messages",
      });

      return jsonOk({ message: created }, 201);
    }

    if (!ctx.activeBusiness || !input.clientId) {
      return jsonError("clientId is required", 400);
    }

    const [client] = await db
      .select()
      .from(schema.clients)
      .where(
        and(
          eq(schema.clients.id, input.clientId),
          eq(schema.clients.businessId, ctx.activeBusiness.id)
        )
      )
      .limit(1);

    if (!client) return jsonError("Client not found", 404);

    const [created] = await db
      .insert(schema.messages)
      .values({
        businessId: ctx.activeBusiness.id,
        clientId: client.id,
        projectId: input.projectId || null,
        senderUserId: ctx.user.id,
        senderRole: "owner",
        body: input.body.trim(),
      })
      .returning();

    const [clientUser] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.clientId, client.id))
      .limit(1);

    if (clientUser) {
      await db.insert(schema.notifications).values({
        userId: clientUser.id,
        businessId: ctx.activeBusiness.id,
        type: "owner_message",
        title: `New message from ${ctx.activeBusiness.name}`,
        message: input.body.trim().slice(0, 140),
        linkUrl: "/client/messages",
      });
    }

    return jsonOk({ message: created }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
