import { z } from "zod";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { generateToken, hashToken } from "@/lib/crypto";
import { computeInvoiceTotals, formatInvoiceNumber } from "@/lib/finance";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const lineItemSchema = z.object({
  description: z.string().min(1),
  unit: z.string().max(40).optional(),
  quantity: z.union([z.number(), z.string()]),
  unitPrice: z.union([z.number(), z.string()]),
  taxRate: z.union([z.number(), z.string()]).nullable().optional(),
});

const createInvoiceSchema = z.object({
  businessId: z.string().uuid(),
  clientId: z.string().uuid(),
  templateId: z.string().uuid().nullable().optional(),
  invoiceNumber: z.string().max(80).optional(),
  title: z.string().max(255).optional(),
  issueDate: z.string(),
  dueDate: z.string(),
  currency: z.string().min(3).max(10),
  discountType: z.enum(["percentage", "fixed"]).nullable().optional(),
  discountValue: z.union([z.number(), z.string()]).nullable().optional(),
  paymentInstructions: z.string().optional(),
  paymentLinkUrl: z.string().optional(),
  notes: z.string().optional(),
  terms: z.string().optional(),
  items: z.array(lineItemSchema).min(1),
});

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId");
    const status = url.searchParams.get("status");
    const q = url.searchParams.get("q")?.trim();
    const page = Math.max(1, Number(url.searchParams.get("page") || 1));
    const limit = Math.min(100, Math.max(10, Number(url.searchParams.get("limit") || 50)));
    if (!businessId) return jsonOk({ invoices: [] });

    await requireBusinessAccess(businessId);
    const db = await ensureDbReady();

    const conditions = [eq(schema.invoices.businessId, businessId)];
    if (status && status !== "all") {
      conditions.push(eq(schema.invoices.status, status));
    }
    if (q) {
      conditions.push(
        or(
          ilike(schema.invoices.invoiceNumber, `%${q}%`),
          ilike(schema.invoices.title, `%${q}%`)
        )!
      );
    }

    const rows = await db
      .select({
        invoice: schema.invoices,
        clientName: schema.clients.name,
        clientCompany: schema.clients.companyName,
        clientPhone: schema.clients.phone,
        clientEmail: schema.clients.email,
      })
      .from(schema.invoices)
      .leftJoin(schema.clients, eq(schema.invoices.clientId, schema.clients.id))
      .where(and(...conditions))
      .orderBy(desc(schema.invoices.issueDate), desc(schema.invoices.createdAt))
      .limit(limit)
      .offset((page - 1) * limit);

    return jsonOk({
      invoices: rows.map((r) => ({
        ...r.invoice,
        clientName: r.clientCompany || r.clientName || "Unknown Client",
        clientPhone: r.clientPhone,
        clientEmail: r.clientEmail,
      })),
      page,
      limit,
      hasMore: rows.length === limit,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = createInvoiceSchema.parse(body);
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
      amountPaid: "0",
    });

    const rawShareToken = generateToken(24);
    const issueDate = new Date(input.issueDate);
    const dueDate = new Date(input.dueDate);
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

    const created = await db.transaction(async (tx) => {
      const seq = business.nextInvoiceSequence;
      const invoiceNumber =
        input.invoiceNumber?.trim() ||
        formatInvoiceNumber(business.invoiceNumberFormat, business.invoicePrefix, seq, issueDate);

      const [inv] = await tx
        .insert(schema.invoices)
        .values({
          businessId: business.id,
          clientId: client.id,
          templateId: input.templateId || null,
          invoiceNumber,
          title: input.title?.trim() || null,
          status: "draft",
          issueDate,
          dueDate,
          currency: input.currency.toUpperCase(),
          subtotal: totals.subtotal,
          discountType: input.discountType || null,
          discountValue: String(input.discountValue || "0"),
          discountTotal: totals.discountTotal,
          taxTotal: totals.taxTotal,
          grandTotal: totals.grandTotal,
          amountPaid: "0.0000",
          balanceDue: totals.grandTotal,
          paymentInstructions:
            input.paymentInstructions ?? business.defaultPaymentInstructions ?? null,
          paymentLinkUrl: input.paymentLinkUrl || `${appUrl}/portal/invoice/${rawShareToken}`,
          notes: input.notes || null,
          terms: input.terms || null,
          shareTokenHash: hashToken(rawShareToken),
        })
        .returning();

      if (!input.invoiceNumber?.trim()) {
        await tx
          .update(schema.businesses)
          .set({ nextInvoiceSequence: seq + 1, updatedAt: new Date() })
          .where(eq(schema.businesses.id, business.id));
      }

      await tx.insert(schema.invoiceItems).values(
        input.items.map((item, idx) => ({
          invoiceId: inv!.id,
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

      return inv!;
    });

    return jsonOk({ invoice: created, shareToken: rawShareToken }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
