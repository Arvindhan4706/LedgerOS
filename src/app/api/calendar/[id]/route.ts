import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const updateCalendarEventSchema = z.object({
  businessId: z.string().uuid(),
  projectId: z.string().uuid().nullable().optional(),
  clientId: z.string().uuid().nullable().optional(),
  title: z.string().min(1).max(200).optional(),
  description: z.string().optional(),
  type: z.enum(["task", "invoice_due", "payment", "meeting", "custom"]).optional(),
  status: z.enum(["pending", "completed", "cancelled"]).optional(),
  startDate: z.string().optional(),
  endDate: z.string().nullable().optional(),
  allDay: z.boolean().optional(),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId");
    if (!businessId) return jsonError("businessId is required", 400);

    await requireBusinessAccess(businessId);
    const db = await ensureDbReady();

    const [event] = await db
      .select()
      .from(schema.calendarEvents)
      .where(and(eq(schema.calendarEvents.id, id), eq(schema.calendarEvents.businessId, businessId)))
      .limit(1);

    if (!event) return jsonError("Event not found", 404);

    return jsonOk({ event });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const input = updateCalendarEventSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const [existing] = await db
      .select()
      .from(schema.calendarEvents)
      .where(and(eq(schema.calendarEvents.id, id), eq(schema.calendarEvents.businessId, business.id)))
      .limit(1);

    if (!existing) return jsonError("Event not found", 404);

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (input.projectId !== undefined) updates.projectId = input.projectId;
    if (input.clientId !== undefined) updates.clientId = input.clientId;
    if (input.title !== undefined) updates.title = input.title.trim();
    if (input.description !== undefined) updates.description = input.description?.trim() || null;
    if (input.type !== undefined) updates.type = input.type;
    if (input.status !== undefined) updates.status = input.status;
    if (input.startDate !== undefined) updates.startDate = new Date(input.startDate);
    if (input.endDate !== undefined) updates.endDate = input.endDate ? new Date(input.endDate) : null;
    if (input.allDay !== undefined) updates.allDay = input.allDay;

    const [updated] = await db
      .update(schema.calendarEvents)
      .set(updates)
      .where(eq(schema.calendarEvents.id, id))
      .returning();

    return jsonOk({ event: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId");
    if (!businessId) return jsonError("businessId is required", 400);

    const { business } = await requireBusinessAccess(businessId);
    const db = await ensureDbReady();

    const [existing] = await db
      .select()
      .from(schema.calendarEvents)
      .where(and(eq(schema.calendarEvents.id, id), eq(schema.calendarEvents.businessId, business.id)))
      .limit(1);

    if (!existing) return jsonError("Event not found", 404);

    await db.delete(schema.calendarEvents).where(eq(schema.calendarEvents.id, id));
    return jsonOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
