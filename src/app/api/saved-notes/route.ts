import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const noteSchema = z.object({
  businessId: z.string().uuid(),
  title: z.string().min(1).max(160),
  category: z.enum(["description", "notes", "payment_instructions", "terms"]),
  content: z.string().min(1),
});

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId");
    if (!businessId) return jsonOk({ notes: [] });
    await requireBusinessAccess(businessId);
    const db = await ensureDbReady();
    const notes = await db
      .select()
      .from(schema.savedNotes)
      .where(eq(schema.savedNotes.businessId, businessId))
      .orderBy(desc(schema.savedNotes.createdAt));
    return jsonOk({ notes });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = noteSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const [created] = await db
      .insert(schema.savedNotes)
      .values({
        businessId: business.id,
        title: input.title.trim(),
        category: input.category,
        content: input.content.trim(),
      })
      .returning();

    return jsonOk({ note: created }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

const patchNoteSchema = z.object({
  id: z.string().uuid(),
  businessId: z.string().uuid(),
  title: z.string().min(1).max(160).optional(),
  category: z.enum(["description", "notes", "payment_instructions", "terms"]).optional(),
  content: z.string().min(1).optional(),
});

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const input = patchNoteSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const updates: Record<string, unknown> = {};
    if (input.title !== undefined) updates.title = input.title.trim();
    if (input.category !== undefined) updates.category = input.category;
    if (input.content !== undefined) updates.content = input.content.trim();

    const [updated] = await db
      .update(schema.savedNotes)
      .set(updates)
      .where(and(eq(schema.savedNotes.id, input.id), eq(schema.savedNotes.businessId, business.id)))
      .returning();

    if (!updated) return jsonError("Saved note not found", 404);
    return jsonOk({ note: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    const businessId = url.searchParams.get("businessId");
    if (!id || !businessId) return jsonOk({ deleted: false });
    await requireBusinessAccess(businessId);
    const db = await ensureDbReady();
    await db
      .delete(schema.savedNotes)
      .where(and(eq(schema.savedNotes.id, id), eq(schema.savedNotes.businessId, businessId)));
    return jsonOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
