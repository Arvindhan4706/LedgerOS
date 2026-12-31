import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import Decimal from "decimal.js";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const incomeSchema = z.object({
  businessId: z.string().uuid(),
  source: z.string().min(1).max(120),
  category: z.string().max(120).optional(),
  description: z.string().min(1),
  amount: z.union([z.number(), z.string()]),
  currency: z.string().min(3).max(10),
  receivedAt: z.string(),
  notes: z.string().optional(),
});

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId");
    if (!businessId) return jsonOk({ income: [] });
    await requireBusinessAccess(businessId);
    const db = await ensureDbReady();

    const rows = await db
      .select()
      .from(schema.incomeEntries)
      .where(eq(schema.incomeEntries.businessId, businessId))
      .orderBy(desc(schema.incomeEntries.receivedAt));

    return jsonOk({ income: rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = incomeSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const amt = new Decimal(input.amount);
    if (amt.lte(0)) return jsonError("Amount must be greater than zero", 400);

    const [created] = await db
      .insert(schema.incomeEntries)
      .values({
        businessId: business.id,
        source: input.source.trim(),
        category: input.category?.trim() || null,
        description: input.description.trim(),
        amount: amt.toFixed(4),
        currency: input.currency.toUpperCase(),
        receivedAt: new Date(input.receivedAt),
        notes: input.notes || null,
      })
      .returning();

    return jsonOk({ income: created }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

const patchIncomeSchema = z.object({
  id: z.string().uuid(),
  businessId: z.string().uuid(),
  source: z.string().min(1).max(120).optional(),
  category: z.string().max(120).nullable().optional(),
  description: z.string().min(1).max(500).optional(),
  amount: z.union([z.number(), z.string()]).optional(),
  currency: z.string().min(3).max(10).optional(),
  receivedAt: z.string().optional(),
  notes: z.string().max(2000).nullable().optional(),
});

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const input = patchIncomeSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const updates: Record<string, unknown> = {};
    if (input.source !== undefined) updates.source = input.source.trim();
    if (input.category !== undefined) updates.category = input.category?.trim() || null;
    if (input.description !== undefined) updates.description = input.description.trim();
    if (input.amount !== undefined) {
      const amt = new Decimal(input.amount);
      if (amt.lte(0)) return jsonError("Amount must be greater than zero", 400);
      updates.amount = amt.toFixed(4);
    }
    if (input.currency !== undefined) updates.currency = input.currency.toUpperCase();
    if (input.receivedAt !== undefined && input.receivedAt.trim() !== "") {
      updates.receivedAt = new Date(input.receivedAt);
    }
    if (input.notes !== undefined) updates.notes = input.notes;

    const [updated] = await db
      .update(schema.incomeEntries)
      .set(updates)
      .where(and(eq(schema.incomeEntries.id, input.id), eq(schema.incomeEntries.businessId, business.id)))
      .returning();

    if (!updated) return jsonError("Income entry not found", 404);
    return jsonOk({ income: updated });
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
      .delete(schema.incomeEntries)
      .where(and(eq(schema.incomeEntries.id, id), eq(schema.incomeEntries.businessId, businessId)));
    return jsonOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
