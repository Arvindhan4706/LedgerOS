import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import {
  canTransitionInvoiceStatus,
  computeInvoiceTotals,
  formatInvoiceNumber,
  type InvoiceStatus,
} from "@/lib/finance";
import { generateToken, hashToken } from "@/lib/crypto";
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

    const [invoice] = await db
      .select()
      .from(schema.invoices)
      .where(and(eq(schema.invoices.id, id), eq(schema.invoices.businessId, businessId)))
      .limit(1);

    if (!invoice) return jsonError("Invoice not found", 404);

    const [client, items, payments] = await Promise.all([
      db.select().from(schema.clients).where(eq(schema.clients.id, invoice.clientId)).limit(1),
      db.select().from(schema.invoiceItems).where(eq(schema.invoiceItems.invoiceId, invoice.id)),
      db
        .select()
        .from(schema.payments)
        .where(eq(schema.payments.invoiceId, invoice.id))
        .orderBy(desc(schema.payments.paidAt)),
    ]);

    return jsonOk({
      invoice,
      client: client[0] ?? null,
      items,
      payments,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const patchInvoiceSchema = z.object({
  businessId: z.string().uuid(),
  action: z.enum(["update", "duplicate"]).default("update"),
  status: z
    .enum([
      "draft",
      "sent",
      "viewed",
      "partially_paid",
      "paid",
      "overdue",
      "cancelled",
      "void",
    ])
    .optional(),
  title: z.string().nullable().optional(),
  clientId: z.string().uuid().optional(),
  templateId: z.string().uuid().nullable().optional(),
  invoiceNumber: z.string().min(1).max(80).optional(),
  issueDate: z.string().optional(),
  dueDate: z.string().optional(),
  currency: z.string().min(3).max(10).optional(),
  notes: z.string().nullable().optional(),
  terms: z.string().nullable().optional(),
  paymentInstructions: z.string().nullable().optional(),
  discountType: z.enum(["percentage", "fixed"]).nullable().optional(),
  discountValue: z.union([z.number(), z.string()]).optional(),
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
    const input = patchInvoiceSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const [existing] = await db
      .select()
      .from(schema.invoices)
      .where(and(eq(schema.invoices.id, id), eq(schema.invoices.businessId, business.id)))
      .limit(1);

    if (!existing) return jsonError("Invoice not found", 404);

    if (input.action === "duplicate") {
      const existingItems = await db
        .select()
        .from(schema.invoiceItems)
        .where(eq(schema.invoiceItems.invoiceId, existing.id));

      const shareToken = generateToken(24);
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
      const duplicated = await db.transaction(async (tx) => {
        const seq = business.nextInvoiceSequence;
        const newNum = formatInvoiceNumber(
          business.invoiceNumberFormat,
          business.invoicePrefix,
          seq
        );
        const [inv] = await tx
          .insert(schema.invoices)
          .values({
            businessId: business.id,
            clientId: existing.clientId,
            templateId: existing.templateId,
            invoiceNumber: newNum,
            title: existing.title ? `${existing.title} (Copy)` : null,
            status: "draft",
            issueDate: new Date(),
            dueDate: new Date(Date.now() + (business.defaultPaymentTermsDays ?? 14) * 86400000),
            currency: existing.currency,
            subtotal: existing.subtotal,
            discountType: existing.discountType,
            discountValue: existing.discountValue,
            discountTotal: existing.discountTotal,
            taxTotal: existing.taxTotal,
            grandTotal: existing.grandTotal,
            amountPaid: "0.0000",
            balanceDue: existing.grandTotal,
            paymentInstructions: existing.paymentInstructions,
            paymentLinkUrl: `${appUrl}/portal/invoice/${shareToken}`,
            notes: existing.notes,
            terms: existing.terms,
            shareTokenHash: hashToken(shareToken),
          })
          .returning();

        await tx
          .update(schema.businesses)
          .set({ nextInvoiceSequence: seq + 1 })
          .where(eq(schema.businesses.id, business.id));

        if (existingItems.length > 0) {
          await tx.insert(schema.invoiceItems).values(
            existingItems.map((it) => ({
              invoiceId: inv!.id,
              description: it.description,
              unit: it.unit,
              quantity: it.quantity,
              unitPrice: it.unitPrice,
              taxRate: it.taxRate,
              lineSubtotal: it.lineSubtotal,
              lineTax: it.lineTax,
              lineTotal: it.lineTotal,
              sortOrder: it.sortOrder,
            }))
          );
        }
        return inv!;
      });

      return jsonOk({ invoice: duplicated }, 201);
    }

    if (input.status && input.status !== existing.status) {
      if (
        !canTransitionInvoiceStatus(
          existing.status as InvoiceStatus,
          input.status as InvoiceStatus
        )
      ) {
        return jsonError(
          `Invalid invoice status transition from '${existing.status}' to '${input.status}'`,
          400
        );
      }
    }

    const updated = await db.transaction(async (tx) => {
      const updates: Record<string, unknown> = { updatedAt: new Date() };
      if (input.status) {
        updates.status = input.status;
        if (input.status === "sent" && !existing.sentAt) updates.sentAt = new Date();
        if (input.status === "paid" && !existing.paidAt) updates.paidAt = new Date();
      }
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
      if (input.templateId !== undefined) updates.templateId = input.templateId;
      if (input.invoiceNumber !== undefined && input.invoiceNumber.trim() !== "") {
        updates.invoiceNumber = input.invoiceNumber.trim();
      }
      if (input.currency !== undefined && input.currency.trim() !== "") {
        updates.currency = input.currency.trim().toUpperCase();
      }
      if (input.title !== undefined) updates.title = input.title;
      if (input.issueDate !== undefined && input.issueDate.trim() !== "") {
        updates.issueDate = new Date(input.issueDate);
      }
      if (input.dueDate !== undefined && input.dueDate.trim() !== "") {
        updates.dueDate = new Date(input.dueDate);
      }
      if (input.notes !== undefined) updates.notes = input.notes;
      if (input.terms !== undefined) updates.terms = input.terms;
      if (input.paymentInstructions !== undefined) {
        updates.paymentInstructions = input.paymentInstructions;
      }
      if (input.discountType !== undefined) {
        updates.discountType = input.discountType;
      }
      if (input.discountValue !== undefined) {
        updates.discountValue = String(input.discountValue);
      }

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
          amountPaid: existing.amountPaid,
        });
        updates.subtotal = totals.subtotal;
        updates.discountTotal = totals.discountTotal;
        updates.taxTotal = totals.taxTotal;
        updates.grandTotal = totals.grandTotal;
        updates.balanceDue = totals.balanceDue;

        await tx
          .delete(schema.invoiceItems)
          .where(eq(schema.invoiceItems.invoiceId, existing.id));

        await tx.insert(schema.invoiceItems).values(
          input.items.map((item, idx) => ({
            invoiceId: existing.id,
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

      const [inv] = await tx
        .update(schema.invoices)
        .set(updates)
        .where(eq(schema.invoices.id, existing.id))
        .returning();

      return inv!;
    });

    return jsonOk({ invoice: updated });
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
      .from(schema.invoices)
      .where(and(eq(schema.invoices.id, id), eq(schema.invoices.businessId, business.id)))
      .limit(1);

    if (!existing) return jsonError("Invoice not found", 404);
    if (existing.status !== "draft") {
      return jsonError("Only draft invoices can be deleted.", 400);
    }

    await db.delete(schema.invoices).where(eq(schema.invoices.id, existing.id));
    return jsonOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
