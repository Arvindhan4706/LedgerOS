import { z } from "zod";
import { and, desc, eq, gte, lte } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const calendarEventSchema = z.object({
  businessId: z.string().uuid(),
  projectId: z.string().uuid().nullable().optional(),
  clientId: z.string().uuid().nullable().optional(),
  title: z.string().min(1).max(200),
  description: z.string().optional(),
  type: z.enum(["task", "invoice_due", "payment", "meeting", "custom"]).default("task"),
  status: z.enum(["pending", "completed", "cancelled"]).default("pending"),
  startDate: z.string(),
  endDate: z.string().nullable().optional(),
  allDay: z.boolean().default(true),
});

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId");
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");

    if (!businessId) return jsonError("businessId is required", 400);

    await requireBusinessAccess(businessId);
    const db = await ensureDbReady();

    const conditions = [eq(schema.calendarEvents.businessId, businessId)];
    if (from) conditions.push(gte(schema.calendarEvents.startDate, new Date(from)));
    if (to) conditions.push(lte(schema.calendarEvents.startDate, new Date(to)));

    const rows = await db
      .select()
      .from(schema.calendarEvents)
      .where(and(...conditions))
      .orderBy(desc(schema.calendarEvents.startDate));

    return jsonOk({ events: rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = calendarEventSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const [created] = await db
      .insert(schema.calendarEvents)
      .values({
        businessId: business.id,
        projectId: input.projectId || null,
        clientId: input.clientId || null,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        type: input.type,
        status: input.status,
        startDate: new Date(input.startDate),
        endDate: input.endDate ? new Date(input.endDate) : null,
        allDay: input.allDay,
      })
      .returning();

    return jsonOk({ event: created }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
