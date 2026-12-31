import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import {
  canTransitionEstimateStatus,
  computeInvoiceTotals,
  type EstimateStatus,
} from "@/lib/finance";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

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

    const [estimate] = await db
      .select()
      .from(schema.estimates)
      .where(and(eq(schema.estimates.id, id), eq(schema.estimates.businessId, businessId)))
      .limit(1);

    if (!estimate) return jsonError("Estimate not found", 404);

    const items = await db
      .select()
      .from(schema.estimateItems)
      .where(eq(schema.estimateItems.estimateId, estimate.id));

    return jsonOk({ estimate, items });
  } catch (err) {
    return handleApiError(err);
  }
}

const patchEstimateSchema = z.object({
  businessId: z.string().uuid(),
  status: z
    .enum(["draft", "sent", "viewed", "accepted", "rejected", "expired", "converted"])
    .optional(),
  clientId: z.string().uuid().optional(),
  projectId: z.string().uuid().nullable().optional(),
  estimateNumber: z.string().min(1).max(80).optional(),
  title: z.string().nullable().optional(),
  issueDate: z.string().optional(),
  expiresAt: z.string().nullable().optional(),
  currency: z.string().min(3).max(10).optional(),
  discountType: z.enum(["percentage", "fixed"]).nullable().optional(),
  discountValue: z.union([z.number(), z.string()]).optional(),
  notes: z.string().nullable().optional(),
  terms: z.string().nullable().optional(),
  items: z
    .array(
      z.object({
        description: z.string().min(1),
        unit: z.string().optional(),
        quantity: z.union([z.number(), z.string()]),
        unitPrice: z.union([z.number(), z.string()]),
        taxRate: z.union([z.number(), z.string()]).nullable().optional(),
      })
    )
    .optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const input = patchEstimateSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const [existing] = await db
      .select()
      .from(schema.estimates)
      .where(and(eq(schema.estimates.id, id), eq(schema.estimates.businessId, business.id)))
      .limit(1);

    if (!existing) return jsonError("Estimate not found", 404);

    if (input.status && input.status !== existing.status) {
      if (
        !canTransitionEstimateStatus(
          existing.status as EstimateStatus,
          input.status as EstimateStatus
        )
      ) {
        return jsonError(
          `Invalid estimate status transition from '${existing.status}' to '${input.status}'`,
          400
        );
      }
    }

    const updated = await db.transaction(async (tx) => {
      const updates: Record<string, unknown> = { updatedAt: new Date() };
      if (input.status) updates.status = input.status;
      if (input.clientId !== undefined && input.clientId !== existing.clientId) {
        const [targetClient] = await tx
          .select({ id: schema.clients.id })
          .from(schema.clients)
          .where(
            and(
              eq(schema.clients.id, input.clientId),
              eq(schema.clients.businessId, business.id)
            )
          )
          .limit(1);
        if (!targetClient) {
          throw new Error("Selected client does not belong to this business");
        }
        updates.clientId = input.clientId;
      }
      if (input.projectId !== undefined) updates.projectId = input.projectId;
      if (input.estimateNumber !== undefined && input.estimateNumber.trim() !== "") {
        updates.estimateNumber = input.estimateNumber.trim();
      }
      if (input.title !== undefined) updates.title = input.title;
      if (input.issueDate !== undefined && input.issueDate.trim() !== "") {
        updates.issueDate = new Date(input.issueDate);
      }
      if (input.expiresAt !== undefined) {
        updates.expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
      }
      if (input.currency !== undefined && input.currency.trim() !== "") {
        updates.currency = input.currency.trim().toUpperCase();
      }
      if (input.discountType !== undefined) updates.discountType = input.discountType;
      if (input.discountValue !== undefined) updates.discountValue = String(input.discountValue);
      if (input.notes !== undefined) updates.notes = input.notes;
      if (input.terms !== undefined) updates.terms = input.terms;

      if (input.items) {
        const effectiveDiscountType =
          input.discountType !== undefined
            ? input.discountType
            : (existing.discountType as "percentage" | "fixed" | null);
        const effectiveDiscountValue =
          input.discountValue !== undefined ? input.discountValue : existing.discountValue;
        const totals = computeInvoiceTotals({
          items: input.items,
          invoiceDiscountType: effectiveDiscountType,
          invoiceDiscountValue: effectiveDiscountValue,
          amountPaid: "0",
        });
        updates.subtotal = totals.subtotal;
        updates.discountTotal = totals.discountTotal;
        updates.taxTotal = totals.taxTotal;
        updates.grandTotal = totals.grandTotal;

        await tx
          .delete(schema.estimateItems)
          .where(eq(schema.estimateItems.estimateId, existing.id));

        await tx.insert(schema.estimateItems).values(
          input.items.map((item, idx) => ({
            estimateId: existing.id,
            description: item.description,
            unit: item.unit || null,
            quantity: String(item.quantity),
            unitPrice: String(item.unitPrice),
            taxRate: String(item.taxRate || "0"),
            lineSubtotal: totals.items[idx]!.lineSubtotal,
            lineTax: totals.items[idx]!.lineTax,
            lineTotal: totals.items[idx]!.lineTotal,
            sortOrder: idx,
          }))
        );
      }

      const [est] = await tx
        .update(schema.estimates)
        .set(updates)
        .where(eq(schema.estimates.id, existing.id))
        .returning();

      return est!;
    });

    return jsonOk({ estimate: updated });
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
      .from(schema.estimates)
      .where(and(eq(schema.estimates.id, id), eq(schema.estimates.businessId, business.id)))
      .limit(1);

    if (!existing) return jsonError("Estimate not found", 404);

    await db.delete(schema.estimates).where(eq(schema.estimates.id, existing.id));
    return jsonOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
