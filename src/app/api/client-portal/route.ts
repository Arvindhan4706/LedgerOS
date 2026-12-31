import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import Decimal from "decimal.js";
import { ensureDbReady, schema } from "@/db";
import { requireClientPortalAccess } from "@/lib/auth";
import { generateFinancialPdf } from "@/lib/pdf";
import { formatInvoiceNumber } from "@/lib/finance";
import { generateToken, hashToken } from "@/lib/crypto";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";
import { toDateKey } from "@/lib/date";

export async function GET(req: Request) {
  try {
    const { user, client, business } = await requireClientPortalAccess();
    const db = await ensureDbReady();

    const url = new URL(req.url);
    const pdfInvoiceId = url.searchParams.get("pdfInvoiceId");

    // Client-scoped PDF download (only invoices belonging to this client)
    if (pdfInvoiceId) {
      const [invoice] = await db
        .select()
        .from(schema.invoices)
        .where(
          and(
            eq(schema.invoices.id, pdfInvoiceId),
            eq(schema.invoices.clientId, client.id),
            eq(schema.invoices.businessId, business.id)
          )
        )
        .limit(1);

      if (!invoice) return jsonError("Invoice not found", 404);

      const items = await db
        .select()
        .from(schema.invoiceItems)
        .where(eq(schema.invoiceItems.invoiceId, invoice.id));

      const pdfBytes = await generateFinancialPdf({
        docType: "INVOICE",
        docNumber: invoice.invoiceNumber,
        status: invoice.status,
        issueDate: toDateKey(invoice.issueDate),
        dueDate: toDateKey(invoice.dueDate),
        currency: invoice.currency,
        business: {
          name: business.name,
          email: business.email,
          phone: business.phone,
          address: business.address,
          taxId: business.taxRegistrationNumber,
        },
        client: {
          name: client.name,
          companyName: client.companyName,
          email: client.email,
          address: client.address,
          taxId: client.taxId,
        },
        items: items.map((i) => ({
          description: i.description,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          taxRate: i.taxRate,
          lineTotal: i.lineTotal,
        })),
        subtotal: invoice.subtotal,
        discountTotal: invoice.discountTotal,
        taxTotal: invoice.taxTotal,
        grandTotal: invoice.grandTotal,
        amountPaid: invoice.amountPaid,
        balanceDue: invoice.balanceDue,
        notes: invoice.notes,
        terms: invoice.terms,
        paymentInstructions: invoice.paymentInstructions,
        template: {
          primaryColor: business.brandColor,
          footerText: business.defaultInvoiceFooter,
        },
      });

      return new Response(Buffer.from(pdfBytes), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="${invoice.invoiceNumber}.pdf"`,
        },
      });
    }

    const [projects, invoices, estimates, payments, notifications] = await Promise.all([
      db
        .select()
        .from(schema.projects)
        .where(eq(schema.projects.clientId, client.id))
        .orderBy(desc(schema.projects.createdAt)),
      db
        .select()
        .from(schema.invoices)
        .where(eq(schema.invoices.clientId, client.id))
        .orderBy(desc(schema.invoices.issueDate)),
      db
        .select()
        .from(schema.estimates)
        .where(eq(schema.estimates.clientId, client.id))
        .orderBy(desc(schema.estimates.issueDate)),
      db
        .select()
        .from(schema.payments)
        .where(eq(schema.payments.clientId, client.id))
        .orderBy(desc(schema.payments.paidAt)),
      db
        .select()
        .from(schema.notifications)
        .where(eq(schema.notifications.userId, user.id))
        .orderBy(desc(schema.notifications.createdAt))
        .limit(30),
    ]);

    return jsonOk({
      user: { id: user.id, email: user.email, fullName: user.fullName },
      client,
      freelancer: {
        name: business.name,
        email: business.email,
        phone: business.phone,
        brandColor: business.brandColor,
        defaultPaymentInstructions: business.defaultPaymentInstructions,
      },
      projects,
      invoices,
      estimates,
      payments,
      notifications,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const clientActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("estimate_decision"),
    estimateId: z.string().uuid(),
    decision: z.enum(["accepted", "rejected"]),
  }),
  z.object({
    action: z.literal("update_profile"),
    fullName: z.string().min(1).max(200),
    phone: z.string().max(40).optional(),
    companyName: z.string().max(200).optional(),
    address: z.string().optional(),
  }),
  z.object({
    action: z.literal("submit_payment"),
    invoiceId: z.string().uuid(),
    amount: z.union([z.number(), z.string()]),
    paymentMethod: z.string().min(1).max(64),
    referenceNumber: z.string().min(1).max(120),
    notes: z.string().max(500).optional(),
  }),
]);

export async function POST(req: Request) {
  try {
    const { user, client, business } = await requireClientPortalAccess();
    const body = await req.json();
    const input = clientActionSchema.parse(body);
    const db = await ensureDbReady();

    if (input.action === "estimate_decision") {
      const [est] = await db
        .update(schema.estimates)
        .set({ status: input.decision, updatedAt: new Date() })
        .where(
          and(
            eq(schema.estimates.id, input.estimateId),
            eq(schema.estimates.clientId, client.id)
          )
        )
        .returning();
      if (!est) return jsonError("Estimate not found", 404);

      let convertedInvoiceId: string | null = est.convertedInvoiceId ?? null;
      if (input.decision === "accepted" && !convertedInvoiceId) {
        const estItems = await db
          .select()
          .from(schema.estimateItems)
          .where(eq(schema.estimateItems.estimateId, est.id));

        if (estItems.length > 0) {
          const seq = business.nextInvoiceSequence;
          const issueDate = new Date();
          const dueDate = new Date(
            Date.now() + (business.defaultPaymentTermsDays ?? 14) * 86400000
          );
          const invoiceNumber = formatInvoiceNumber(
            business.invoiceNumberFormat,
            business.invoicePrefix,
            seq,
            issueDate
          );
          const rawShareToken = generateToken(24);
          const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

          const [inv] = await db
            .insert(schema.invoices)
            .values({
              businessId: business.id,
              clientId: client.id,
              projectId: est.projectId,
              invoiceNumber,
              title: est.title,
              status: "draft",
              issueDate,
              dueDate,
              currency: est.currency,
              subtotal: est.subtotal,
              discountType: est.discountType,
              discountValue: est.discountValue,
              discountTotal: est.discountTotal,
              taxTotal: est.taxTotal,
              grandTotal: est.grandTotal,
              amountPaid: "0.0000",
              balanceDue: est.grandTotal,
              paymentInstructions: business.defaultPaymentInstructions ?? null,
              paymentLinkUrl: `${appUrl}/portal/invoice/${rawShareToken}`,
              notes: est.notes,
              terms: est.terms,
              shareTokenHash: hashToken(rawShareToken),
            })
            .returning();

          if (inv) {
            convertedInvoiceId = inv.id;
            await db.insert(schema.invoiceItems).values(
              estItems.map((it, idx) => ({
                invoiceId: inv.id,
                description: it.description,
                unit: it.unit,
                quantity: it.quantity,
                unitPrice: it.unitPrice,
                taxRate: it.taxRate,
                lineSubtotal: it.lineSubtotal,
                lineTax: it.lineTax,
                lineTotal: it.lineTotal,
                sortOrder: idx,
              }))
            );
            await db
              .update(schema.estimates)
              .set({ convertedInvoiceId: inv.id, updatedAt: new Date() })
              .where(eq(schema.estimates.id, est.id));
            await db
              .update(schema.businesses)
              .set({ nextInvoiceSequence: seq + 1, updatedAt: new Date() })
              .where(eq(schema.businesses.id, business.id));
          }
        }
      }

      await db.insert(schema.notifications).values({
        userId: business.userId,
        businessId: business.id,
        type: "estimate_decision",
        title: `Estimate ${est.estimateNumber} ${input.decision}`,
        message: `${client.companyName || client.name} ${input.decision} estimate ${est.estimateNumber}${convertedInvoiceId ? " (draft invoice created)" : ""}.`,
        linkUrl: convertedInvoiceId ? `/app/invoices/${convertedInvoiceId}` : "/app/estimates",
      });

      return jsonOk({ estimate: est, convertedInvoiceId });
    }

    if (input.action === "submit_payment") {
      const [invoice] = await db
        .select()
        .from(schema.invoices)
        .where(
          and(
            eq(schema.invoices.id, input.invoiceId),
            eq(schema.invoices.clientId, client.id),
            eq(schema.invoices.businessId, business.id)
          )
        )
        .limit(1);

      if (!invoice) return jsonError("Invoice not found", 404);
      if (["void", "cancelled", "paid"].includes(invoice.status)) {
        return jsonError(`Invoice cannot accept payments in status '${invoice.status}'`, 400);
      }

      const amt = new Decimal(input.amount);
      if (!amt.isFinite() || amt.lte(0)) {
        return jsonError("Payment amount must be greater than zero", 400);
      }
      const due = new Decimal(invoice.balanceDue);
      if (amt.gt(due)) {
        return jsonError(
          `Payment amount (${amt.toFixed(2)}) exceeds remaining balance due (${due.toFixed(2)})`,
          400
        );
      }

      const ref = input.referenceNumber.trim();
      const [dup] = await db
        .select()
        .from(schema.payments)
        .where(
          and(
            eq(schema.payments.businessId, business.id),
            eq(schema.payments.invoiceId, invoice.id),
            eq(schema.payments.referenceNumber, ref)
          )
        )
        .limit(1);
      if (dup) {
        return jsonOk({ payment: dup, duplicate: true }, 200);
      }

      const [payment] = await db
        .insert(schema.payments)
        .values({
          businessId: business.id,
          clientId: client.id,
          invoiceId: invoice.id,
          amount: amt.toFixed(4),
          currency: invoice.currency,
          paymentMethod: input.paymentMethod,
          provider: "manual",
          referenceNumber: ref,
          status: "pending_verification",
          paidAt: new Date(),
          notes: input.notes?.trim() || null,
          verifiedViaWebhook: false,
        })
        .returning();

      await db.insert(schema.notifications).values({
        userId: business.userId,
        type: "payment_submitted",
        title: `Payment submitted for ${invoice.invoiceNumber}`,
        message: `${client.companyName || client.name} submitted ${invoice.currency} ${amt.toFixed(2)} via ${input.paymentMethod} (Ref: ${ref}). Please verify and confirm receipt.`,
        linkUrl: "/app/payments",
      });

      return jsonOk({ payment }, 201);
    }

    await db.transaction(async (tx) => {
      await tx
        .update(schema.users)
        .set({ fullName: input.fullName.trim(), updatedAt: new Date() })
        .where(eq(schema.users.id, user.id));
      await tx
        .update(schema.clients)
        .set({
          name: input.fullName.trim(),
          phone: input.phone ?? client.phone,
          companyName: input.companyName ?? client.companyName,
          address: input.address ?? client.address,
          updatedAt: new Date(),
        })
        .where(eq(schema.clients.id, client.id));
    });

    return jsonOk({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
