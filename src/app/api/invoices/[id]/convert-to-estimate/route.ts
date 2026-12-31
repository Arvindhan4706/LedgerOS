import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { generateToken, hashToken } from "@/lib/crypto";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const schemaBody = z.object({
  businessId: z.string().uuid(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const input = schemaBody.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const [invoice] = await db
      .select()
      .from(schema.invoices)
      .where(and(eq(schema.invoices.id, id), eq(schema.invoices.businessId, business.id)))
      .limit(1);

    if (!invoice) return jsonError("Invoice not found", 404);

    const items = await db
      .select()
      .from(schema.invoiceItems)
      .where(eq(schema.invoiceItems.invoiceId, invoice.id));

    const shareToken = generateToken(24);
    const estimate = await db.transaction(async (tx) => {
      const seq = business.nextEstimateSequence ?? 1;
      const estimateNumber = `EST-${String(seq).padStart(4, "0")}`;

      const [created] = await tx
        .insert(schema.estimates)
        .values({
          businessId: business.id,
          clientId: invoice.clientId,
          projectId: invoice.projectId,
          estimateNumber,
          title: invoice.title,
          issueDate: new Date(),
          status: "draft",
          currency: invoice.currency,
          subtotal: invoice.subtotal,
          discountType: invoice.discountType,
          discountValue: invoice.discountValue,
          discountTotal: invoice.discountTotal,
          taxTotal: invoice.taxTotal,
          grandTotal: invoice.grandTotal,
          notes: invoice.notes,
          terms: invoice.terms,
          shareTokenHash: hashToken(shareToken),
        })
        .returning();

      if (items.length > 0 && created) {
        await tx.insert(schema.estimateItems).values(
          items.map((it, idx) => ({
            estimateId: created.id,
            description: it.description,
            quantity: it.quantity,
            unit: it.unit,
            unitPrice: it.unitPrice,
            taxRate: it.taxRate,
            lineSubtotal: it.lineSubtotal,
            lineTax: it.lineTax,
            lineTotal: it.lineTotal,
            sortOrder: it.sortOrder ?? idx,
          }))
        );
      }

      await tx
        .update(schema.businesses)
        .set({ nextEstimateSequence: seq + 1, updatedAt: new Date() })
        .where(eq(schema.businesses.id, business.id));

      return created;
    });

    return jsonOk({ estimate }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
