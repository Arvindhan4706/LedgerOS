import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { generateToken, hashToken } from "@/lib/crypto";
import { formatInvoiceNumber } from "@/lib/finance";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const convertSchema = z.object({
  businessId: z.string().uuid(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const input = convertSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const [estimate] = await db
      .select()
      .from(schema.estimates)
      .where(and(eq(schema.estimates.id, id), eq(schema.estimates.businessId, business.id)))
      .limit(1);

    if (!estimate) return jsonError("Estimate not found", 404);
    if (estimate.status === "converted" || estimate.convertedInvoiceId) {
      return jsonError("Estimate has already been converted", 400);
    }

    const estItems = await db
      .select()
      .from(schema.estimateItems)
      .where(eq(schema.estimateItems.estimateId, estimate.id));

    const shareToken = generateToken(24);
    const now = new Date();
    const dueDate = new Date(now.getTime() + (business.defaultPaymentTermsDays ?? 14) * 86400000);
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

    const createdInvoice = await db.transaction(async (tx) => {
      const seq = business.nextInvoiceSequence;
      const invoiceNumber = formatInvoiceNumber(
        business.invoiceNumberFormat,
        business.invoicePrefix,
        seq,
        now
      );

      const [inv] = await tx
        .insert(schema.invoices)
        .values({
          businessId: business.id,
          clientId: estimate.clientId,
          projectId: estimate.projectId,
          invoiceNumber,
          title: estimate.title,
          status: "draft",
          issueDate: now,
          dueDate,
          currency: estimate.currency,
          subtotal: estimate.subtotal,
          discountType: estimate.discountType,
          discountValue: estimate.discountValue,
          discountTotal: estimate.discountTotal,
          taxTotal: estimate.taxTotal,
          grandTotal: estimate.grandTotal,
          amountPaid: "0.0000",
          balanceDue: estimate.grandTotal,
          notes: estimate.notes,
          terms: estimate.terms,
          paymentInstructions: business.defaultPaymentInstructions,
          paymentLinkUrl: `${appUrl}/portal/invoice/${shareToken}`,
          shareTokenHash: hashToken(shareToken),
        })
        .returning();

      await tx
        .update(schema.businesses)
        .set({ nextInvoiceSequence: seq + 1 })
        .where(eq(schema.businesses.id, business.id));

      if (estItems.length > 0) {
        await tx.insert(schema.invoiceItems).values(
          estItems.map((it) => ({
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

      await tx
        .update(schema.estimates)
        .set({
          status: "converted",
          convertedInvoiceId: inv!.id,
          updatedAt: now,
        })
        .where(eq(schema.estimates.id, estimate.id));

      return inv!;
    });

    return jsonOk({ invoice: createdInvoice }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
