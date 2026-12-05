import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { getAuthContext, requireBusinessAccess } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const createProjectSchema = z.object({
  businessId: z.string().uuid(),
  clientId: z.string().uuid(),
  name: z.string().min(1).max(200),
  description: z.string().optional(),
  startDate: z.string().nullable().optional(),
  deadline: z.string().nullable().optional(),
});

export async function GET(req: Request) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return jsonError("Unauthorized", 401);
    const db = await ensureDbReady();

    if (ctx.user.role === "client") {
      if (!ctx.user.clientId) return jsonOk({ projects: [] });
      const rows = await db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.clientId, ctx.user.clientId))
        .orderBy(desc(schema.projects.createdAt));
      return jsonOk({ projects: rows });
    }

    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId") || ctx.activeBusiness?.id;
    if (!businessId) return jsonOk({ projects: [] });

    await requireBusinessAccess(businessId, { userId: ctx.user.id, db });

    const rows = await db
      .select({
        project: schema.projects,
        clientName: schema.clients.name,
        clientCompany: schema.clients.companyName,
      })
      .from(schema.projects)
      .leftJoin(schema.clients, eq(schema.projects.clientId, schema.clients.id))
      .where(eq(schema.projects.businessId, businessId))
      .orderBy(desc(schema.projects.createdAt));

    return jsonOk({
      projects: rows.map((r) => ({
        ...r.project,
        clientName: r.clientCompany || r.clientName || "Client",
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = createProjectSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const [client] = await db
      .select()
      .from(schema.clients)
      .where(and(eq(schema.clients.id, input.clientId), eq(schema.clients.businessId, business.id)))
      .limit(1);

    if (!client) return jsonError("Client not found", 404);

    const [project] = await db
      .insert(schema.projects)
      .values({
        businessId: business.id,
        clientId: client.id,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        startDate: input.startDate ? new Date(input.startDate) : null,
        deadline: input.deadline ? new Date(input.deadline) : null,
      })
      .returning();

    return jsonOk({ project }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
