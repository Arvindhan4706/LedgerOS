import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import Decimal from "decimal.js";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const productSchema = z.object({
  businessId: z.string().uuid(),
  name: z.string().min(1).max(200),
  description: z.string().optional(),
  unit: z.string().max(40).optional(),
  unitPrice: z.union([z.number(), z.string()]),
  taxRate: z.union([z.number(), z.string()]).default("0"),
  currency: z.string().max(10).optional(),
});

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId");
    if (!businessId) return jsonOk({ products: [] });
    await requireBusinessAccess(businessId);
    const db = await ensureDbReady();
    const products = await db
      .select()
      .from(schema.productsServices)
      .where(eq(schema.productsServices.businessId, businessId))
      .orderBy(desc(schema.productsServices.createdAt));
    return jsonOk({ products });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = productSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const [created] = await db
      .insert(schema.productsServices)
      .values({
        businessId: business.id,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        unit: input.unit?.trim() || null,
        unitPrice: String(input.unitPrice),
        taxRate: String(input.taxRate ?? "0"),
        currency: input.currency?.toUpperCase() || business.defaultCurrency || null,
      })
      .returning();

    return jsonOk({ product: created }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

const patchProductSchema = z.object({
  id: z.string().uuid(),
  businessId: z.string().uuid(),
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(1000).nullable().optional(),
  unitPrice: z.union([z.number(), z.string()]).optional(),
  taxRate: z.union([z.number(), z.string()]).optional(),
  unit: z.string().max(40).nullable().optional(),
  currency: z.string().max(10).optional(),
});

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const input = patchProductSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const updates: Record<string, unknown> = {};
    if (input.name !== undefined) updates.name = input.name.trim();
    if (input.description !== undefined) updates.description = input.description?.trim() || null;
    if (input.unitPrice !== undefined) updates.unitPrice = new Decimal(input.unitPrice).toFixed(4);
    if (input.taxRate !== undefined) updates.taxRate = new Decimal(input.taxRate).toFixed(4);
    if (input.unit !== undefined) updates.unit = input.unit?.trim() || null;
    if (input.currency !== undefined) updates.currency = input.currency.toUpperCase();

    const [updated] = await db
      .update(schema.productsServices)
      .set(updates)
      .where(and(eq(schema.productsServices.id, input.id), eq(schema.productsServices.businessId, business.id)))
      .returning();

    if (!updated) return jsonError("Product not found", 404);
    return jsonOk({ product: updated });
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
      .delete(schema.productsServices)
      .where(and(eq(schema.productsServices.id, id), eq(schema.productsServices.businessId, businessId)));
    return jsonOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
