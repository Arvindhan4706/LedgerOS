import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { generateToken, hashToken } from "@/lib/crypto";
import { computeInvoiceTotals, formatInvoiceNumber } from "@/lib/finance";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const createEstimateSchema = z.object({
  businessId: z.string().uuid(),
  clientId: z.string().uuid(),
  estimateNumber: z.string().max(80).optional(),
  title: z.string().max(255).optional(),
  issueDate: z.string(),
  expiresAt: z.string().nullable().optional(),
  currency: z.string().min(3).max(10),
  discountType: z.enum(["percentage", "fixed"]).nullable().optional(),
  discountValue: z.union([z.number(), z.string()]).nullable().optional(),
  notes: z.string().optional(),
  terms: z.string().optional(),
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
    .min(1),
});

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId");
    if (!businessId) return jsonOk({ estimates: [] });

    await requireBusinessAccess(businessId);
    const db = await ensureDbReady();

    const rows = await db
      .select({
        estimate: schema.estimates,
        clientName: schema.clients.name,
        clientCompany: schema.clients.companyName,
      })
      .from(schema.estimates)
      .leftJoin(schema.clients, eq(schema.estimates.clientId, schema.clients.id))
      .where(eq(schema.estimates.businessId, businessId))
      .orderBy(desc(schema.estimates.issueDate));

    return jsonOk({
      estimates: rows.map((r) => ({
        ...r.estimate,
        clientName: r.clientCompany || r.clientName || "Unknown Client",
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = createEstimateSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const [client] = await db
      .select()
      .from(schema.clients)
      .where(and(eq(schema.clients.id, input.clientId), eq(schema.clients.businessId, business.id)))
      .limit(1);

    if (!client) return jsonError("Client not found", 404);

    const totals = computeInvoiceTotals({
      items: input.items,
      invoiceDiscountType: input.discountType,
      invoiceDiscountValue: input.discountValue,
    });

    const shareToken = generateToken(24);
    const issueDate = new Date(input.issueDate);

    const created = await db.transaction(async (tx) => {
      const seq = business.nextEstimateSequence;
      const estimateNumber =
        input.estimateNumber?.trim() ||
        formatInvoiceNumber(null, business.estimatePrefix || "EST", seq, issueDate);

      const [est] = await tx
        .insert(schema.estimates)
        .values({
          businessId: business.id,
          clientId: client.id,
          estimateNumber,
          title: input.title?.trim() || null,
          status: "draft",
          issueDate,
          expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
          currency: input.currency.toUpperCase(),
          subtotal: totals.subtotal,
          discountType: input.discountType || null,
          discountValue: String(input.discountValue || "0"),
          discountTotal: totals.discountTotal,
          taxTotal: totals.taxTotal,
          grandTotal: totals.grandTotal,
          notes: input.notes || null,
          terms: input.terms || null,
          shareTokenHash: hashToken(shareToken),
        })
        .returning();

      if (!input.estimateNumber?.trim()) {
        await tx
          .update(schema.businesses)
          .set({ nextEstimateSequence: seq + 1 })
          .where(eq(schema.businesses.id, business.id));
      }

      await tx.insert(schema.estimateItems).values(
        input.items.map((it, idx) => ({
          estimateId: est!.id,
          description: it.description,
          unit: it.unit || null,
          quantity: String(it.quantity),
          unitPrice: String(it.unitPrice),
          taxRate: String(it.taxRate || "0"),
          lineSubtotal: totals.items[idx]!.lineSubtotal,
          lineTax: totals.items[idx]!.lineTax,
          lineTotal: totals.items[idx]!.lineTotal,
          sortOrder: idx,
        }))
      );

      return est!;
    });

    return jsonOk({ estimate: created, shareToken }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
