import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import Decimal from "decimal.js";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const expenseSchema = z.object({
  businessId: z.string().uuid(),
  categoryName: z.string().max(120).optional(),
  vendor: z.string().max(160).optional(),
  description: z.string().min(1),
  amount: z.union([z.number(), z.string()]),
  currency: z.string().min(3).max(10),
  expenseDate: z.string(),
  isTaxDeductible: z.boolean().default(false),
  receiptFileName: z.string().max(255).optional(),
  receiptDataUrl: z.string().optional(),
  notes: z.string().optional(),
});

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId");
    if (!businessId) return jsonOk({ expenses: [] });

    await requireBusinessAccess(businessId);
    const db = await ensureDbReady();

    const rows = await db
      .select({
        id: schema.expenses.id,
        businessId: schema.expenses.businessId,
        vendor: schema.expenses.vendor,
        categoryName: schema.expenses.categoryName,
        description: schema.expenses.description,
        amount: schema.expenses.amount,
        currency: schema.expenses.currency,
        expenseDate: schema.expenses.expenseDate,
        isTaxDeductible: schema.expenses.isTaxDeductible,
        receiptFileName: schema.expenses.receiptFileName,
        notes: schema.expenses.notes,
        createdAt: schema.expenses.createdAt,
      })
      .from(schema.expenses)
      .where(eq(schema.expenses.businessId, businessId))
      .orderBy(desc(schema.expenses.expenseDate));

    return jsonOk({ expenses: rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = expenseSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const amt = new Decimal(input.amount);
    if (amt.lte(0)) return jsonError("Expense amount must be greater than zero", 400);

    const [created] = await db
      .insert(schema.expenses)
      .values({
        businessId: business.id,
        categoryName: input.categoryName?.trim() || null,
        vendor: input.vendor?.trim() || null,
        description: input.description.trim(),
        amount: amt.toFixed(4),
        currency: input.currency.toUpperCase(),
        expenseDate: new Date(input.expenseDate),
        isTaxDeductible: input.isTaxDeductible,
        receiptFileName: input.receiptFileName || null,
        receiptDataUrl: input.receiptDataUrl || null,
        notes: input.notes || null,
      })
      .returning();

    return jsonOk({ expense: created }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

const patchExpenseSchema = z.object({
  id: z.string().uuid(),
  businessId: z.string().uuid(),
  categoryName: z.string().max(120).nullable().optional(),
  vendor: z.string().max(160).nullable().optional(),
  description: z.string().min(1).max(500).optional(),
  amount: z.union([z.number(), z.string()]).optional(),
  currency: z.string().min(3).max(10).optional(),
  expenseDate: z.string().optional(),
  isTaxDeductible: z.boolean().optional(),
  notes: z.string().max(2000).nullable().optional(),
});

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const input = patchExpenseSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const updates: Record<string, unknown> = {};
    if (input.categoryName !== undefined) updates.categoryName = input.categoryName?.trim() || null;
    if (input.vendor !== undefined) updates.vendor = input.vendor?.trim() || null;
    if (input.description !== undefined) updates.description = input.description.trim();
    if (input.amount !== undefined) {
      const amt = new Decimal(input.amount);
      if (amt.lte(0)) return jsonError("Expense amount must be greater than zero", 400);
      updates.amount = amt.toFixed(4);
    }
    if (input.currency !== undefined) updates.currency = input.currency.toUpperCase();
    if (input.expenseDate !== undefined && input.expenseDate.trim() !== "") {
      updates.expenseDate = new Date(input.expenseDate);
    }
    if (input.isTaxDeductible !== undefined) updates.isTaxDeductible = input.isTaxDeductible;
    if (input.notes !== undefined) updates.notes = input.notes;

    const [updated] = await db
      .update(schema.expenses)
      .set(updates)
      .where(and(eq(schema.expenses.id, input.id), eq(schema.expenses.businessId, business.id)))
      .returning();

    if (!updated) return jsonError("Expense not found", 404);
    return jsonOk({ expense: updated });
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

    const { business } = await requireBusinessAccess(businessId);
    const db = await ensureDbReady();

    await db
      .delete(schema.expenses)
      .where(and(eq(schema.expenses.id, id), eq(schema.expenses.businessId, business.id)));

    return jsonOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
