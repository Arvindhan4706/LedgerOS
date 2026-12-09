import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const scheduleSchema = z.object({
  businessId: z.string().uuid(),
  clientId: z.string().uuid(),
  title: z.string().min(1).max(200),
  frequency: z.enum(["weekly", "monthly", "quarterly", "yearly"]),
  startDate: z.string(),
  endDate: z.string().nullable().optional(),
  currency: z.string().min(3).max(10),
  autoSendEmail: z.boolean().default(false),
  notes: z.string().optional(),
  terms: z.string().optional(),
  items: z
    .array(
      z.object({
        description: z.string().min(1),
        quantity: z.union([z.number(), z.string()]),
        unitPrice: z.union([z.number(), z.string()]),
        taxRate: z.union([z.number(), z.string()]).optional(),
      })
    )
    .min(1),
});

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId");
    if (!businessId) return jsonOk({ schedules: [] });

    await requireBusinessAccess(businessId);
    const db = await ensureDbReady();

    const rows = await db
      .select({
        schedule: schema.recurringBillingSchedules,
        clientName: schema.clients.name,
        clientCompany: schema.clients.companyName,
      })
      .from(schema.recurringBillingSchedules)
      .leftJoin(schema.clients, eq(schema.recurringBillingSchedules.clientId, schema.clients.id))
      .where(eq(schema.recurringBillingSchedules.businessId, businessId))
      .orderBy(desc(schema.recurringBillingSchedules.createdAt));

    return jsonOk({
      schedules: rows.map((r) => ({
        ...r.schedule,
        clientName: r.clientCompany || r.clientName || "Unknown Client",
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = scheduleSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const [client] = await db
      .select()
      .from(schema.clients)
      .where(and(eq(schema.clients.id, input.clientId), eq(schema.clients.businessId, business.id)))
      .limit(1);

    if (!client) return jsonError("Client not found", 404);

    const startDate = new Date(input.startDate);
    const [created] = await db
      .insert(schema.recurringBillingSchedules)
      .values({
        businessId: business.id,
        clientId: client.id,
        title: input.title.trim(),
        frequency: input.frequency,
        startDate,
        endDate: input.endDate ? new Date(input.endDate) : null,
        nextRunAt: startDate,
        currency: input.currency.toUpperCase(),
        lineItemsTemplate: input.items,
        notes: input.notes || null,
        terms: input.terms || null,
        autoSendEmail: input.autoSendEmail,
        status: "active",
      })
      .returning();

    return jsonOk({ schedule: created }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const body = (await req.json()) as { businessId?: string; id?: string; status?: string };
    if (!body.businessId || !body.id) return jsonError("businessId and id are required", 400);
    await requireBusinessAccess(body.businessId);
    const db = await ensureDbReady();

    const [updated] = await db
      .update(schema.recurringBillingSchedules)
      .set({ status: body.status || "paused" })
      .where(
        and(
          eq(schema.recurringBillingSchedules.id, body.id),
          eq(schema.recurringBillingSchedules.businessId, body.businessId)
        )
      )
      .returning();

    return jsonOk({ schedule: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    const businessId = url.searchParams.get("businessId");
    if (!id || !businessId) return jsonError("id and businessId are required", 400);

    await requireBusinessAccess(businessId);
    const db = await ensureDbReady();
    await db
      .delete(schema.recurringBillingSchedules)
      .where(
        and(
          eq(schema.recurringBillingSchedules.id, id),
          eq(schema.recurringBillingSchedules.businessId, businessId)
        )
      );

    return jsonOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
