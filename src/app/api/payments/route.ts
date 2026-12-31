import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import Decimal from "decimal.js";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const recordPaymentSchema = z.object({
  businessId: z.string().uuid(),
  invoiceId: z.string().uuid().optional(),
  clientId: z.string().uuid().optional(),
  amount: z.union([z.number(), z.string()]),
  currency: z.string().min(3).max(10),
  paymentMethod: z.string().min(1).max(64),
  provider: z.enum(["manual", "stripe", "razorpay", "paypal"]).default("manual"),
  referenceNumber: z.string().max(120).optional(),
  idempotencyKey: z.string().max(128).optional(),
  paidAt: z.string().optional(),
  notes: z.string().optional(),
});

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId");
    if (!businessId) return jsonOk({ payments: [] });

    await requireBusinessAccess(businessId);
    const db = await ensureDbReady();

    const rows = await db
      .select({
        payment: schema.payments,
        clientName: schema.clients.name,
        clientCompany: schema.clients.companyName,
        invoiceNumber: schema.invoices.invoiceNumber,
      })
      .from(schema.payments)
      .leftJoin(schema.clients, eq(schema.payments.clientId, schema.clients.id))
      .leftJoin(schema.invoices, eq(schema.payments.invoiceId, schema.invoices.id))
      .where(eq(schema.payments.businessId, businessId))
      .orderBy(desc(schema.payments.paidAt));

    return jsonOk({
      payments: rows.map((r) => ({
        ...r.payment,
        clientName: r.clientCompany || r.clientName || null,
        invoiceNumber: r.invoiceNumber || null,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = recordPaymentSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const amt = new Decimal(input.amount);
    if (amt.lte(0)) return jsonError("Payment amount must be greater than zero", 400);

    if (input.idempotencyKey) {
      const [existing] = await db
        .select()
        .from(schema.payments)
        .where(
          and(
            eq(schema.payments.businessId, business.id),
            eq(schema.payments.idempotencyKey, input.idempotencyKey)
          )
        )
        .limit(1);
      if (existing) {
        return jsonOk({ payment: existing, idempotentReplay: true }, 200);
      }
    }

    const paidAt = input.paidAt ? new Date(input.paidAt) : new Date();

    const created = await db.transaction(async (tx) => {
      let resolvedClientId = input.clientId || null;
      let invNumber = "";

      if (input.invoiceId) {
        const [inv] = await tx
          .select()
          .from(schema.invoices)
          .where(
            and(eq(schema.invoices.id, input.invoiceId), eq(schema.invoices.businessId, business.id))
          )
          .limit(1);

        if (!inv) throw new Error("Invoice not found");
        if (["void", "cancelled"].includes(inv.status)) {
          throw new Error("Cannot record payment on a void or cancelled invoice");
        }
        resolvedClientId = inv.clientId;
        invNumber = inv.invoiceNumber;

        const currentDue = new Decimal(inv.balanceDue);
        if (amt.gt(currentDue)) {
          throw new Error(
            `Payment amount (${amt.toFixed(2)}) exceeds remaining balance due (${currentDue.toFixed(2)})`
          );
        }
        const newPaid = new Decimal(inv.amountPaid).plus(amt);
        const newDue = Decimal.max(0, currentDue.minus(amt));
        const nextStatus = newDue.lte(0) ? "paid" : "partially_paid";

        await tx
          .update(schema.invoices)
          .set({
            amountPaid: newPaid.toFixed(4),
            balanceDue: newDue.toFixed(4),
            status: nextStatus,
            paidAt: nextStatus === "paid" ? paidAt : inv.paidAt,
            updatedAt: new Date(),
          })
          .where(eq(schema.invoices.id, inv.id));
      }

      const [payment] = await tx
        .insert(schema.payments)
        .values({
          businessId: business.id,
          clientId: resolvedClientId,
          invoiceId: input.invoiceId || null,
          amount: amt.toFixed(4),
          currency: input.currency.toUpperCase(),
          paymentMethod: input.paymentMethod,
          provider: input.provider,
          referenceNumber: input.referenceNumber || null,
          idempotencyKey: input.idempotencyKey || null,
          status: "completed",
          paidAt,
          notes: input.notes || null,
        })
        .returning();

      // Automatically record in freelance income ledger linked by paymentId (no double counting)
      await tx.insert(schema.incomeEntries).values({
        businessId: business.id,
        source: input.paymentMethod,
        category: "Invoice Payment",
        description: invNumber ? `Payment for ${invNumber}` : "Client payment",
        amount: amt.toFixed(4),
        currency: input.currency.toUpperCase(),
        receivedAt: paidAt,
        paymentId: payment!.id,
      });

      return payment!;
    });

    return jsonOk({ payment: created }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

const patchPaymentSchema = z.object({
  businessId: z.string().uuid(),
  paymentId: z.string().uuid(),
  action: z.enum(["approve", "reject"]),
});

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const input = patchPaymentSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const updated = await db.transaction(async (tx) => {
      const [payment] = await tx
        .select()
        .from(schema.payments)
        .where(
          and(
            eq(schema.payments.id, input.paymentId),
            eq(schema.payments.businessId, business.id)
          )
        )
        .limit(1);

      if (!payment) throw new Error("Payment not found");
      if (payment.status !== "pending_verification") {
        throw new Error(`Payment is already '${payment.status}'`);
      }

      if (input.action === "reject") {
        const [rejected] = await tx
          .update(schema.payments)
          .set({ status: "rejected" })
          .where(eq(schema.payments.id, payment.id))
          .returning();

        if (payment.clientId) {
          const [clientUser] = await tx
            .select({ id: schema.users.id })
            .from(schema.users)
            .where(eq(schema.users.clientId, payment.clientId))
            .limit(1);
          if (clientUser) {
            await tx.insert(schema.notifications).values({
              userId: clientUser.id,
              type: "payment_rejected",
              title: "Payment verification rejected",
              message: `Your submitted payment of ${payment.currency} ${new Decimal(payment.amount).toFixed(2)} (Ref: ${payment.referenceNumber || "N/A"}) could not be verified. Please contact ${business.name}.`,
              linkUrl: "/client/payments",
            });
          }
        }
        return rejected!;
      }

      const amt = new Decimal(payment.amount);
      let invNumber = "";
      if (payment.invoiceId) {
        const [inv] = await tx
          .select()
          .from(schema.invoices)
          .where(
            and(
              eq(schema.invoices.id, payment.invoiceId),
              eq(schema.invoices.businessId, business.id)
            )
          )
          .limit(1);
        if (!inv) throw new Error("Invoice not found");
        if (["void", "cancelled"].includes(inv.status)) {
          throw new Error("Cannot apply payment to a void or cancelled invoice");
        }
        invNumber = inv.invoiceNumber;
        const currentDue = new Decimal(inv.balanceDue);
        if (amt.gt(currentDue)) {
          throw new Error(
            `Payment amount (${amt.toFixed(2)}) exceeds remaining balance due (${currentDue.toFixed(2)})`
          );
        }
        const newPaid = new Decimal(inv.amountPaid).plus(amt);
        const newDue = Decimal.max(0, currentDue.minus(amt));
        const nextStatus = newDue.lte(0) ? "paid" : "partially_paid";

        await tx
          .update(schema.invoices)
          .set({
            amountPaid: newPaid.toFixed(4),
            balanceDue: newDue.toFixed(4),
            status: nextStatus,
            paidAt: nextStatus === "paid" ? payment.paidAt : inv.paidAt,
            updatedAt: new Date(),
          })
          .where(eq(schema.invoices.id, inv.id));
      }

      const [approved] = await tx
        .update(schema.payments)
        .set({ status: "completed" })
        .where(eq(schema.payments.id, payment.id))
        .returning();

      await tx.insert(schema.incomeEntries).values({
        businessId: business.id,
        source: payment.paymentMethod,
        category: "Invoice Payment",
        description: invNumber ? `Payment for ${invNumber}` : "Client payment",
        amount: amt.toFixed(4),
        currency: payment.currency,
        receivedAt: payment.paidAt,
        paymentId: payment.id,
      });

      if (payment.clientId) {
        const [clientUser] = await tx
          .select({ id: schema.users.id })
          .from(schema.users)
          .where(eq(schema.users.clientId, payment.clientId))
          .limit(1);
        if (clientUser) {
          await tx.insert(schema.notifications).values({
            userId: clientUser.id,
            type: "payment_confirmed",
            title: invNumber ? `Payment confirmed for ${invNumber}` : "Payment confirmed",
            message: `Your payment of ${payment.currency} ${amt.toFixed(2)} (Ref: ${payment.referenceNumber || "N/A"}) has been confirmed by ${business.name}.`,
            linkUrl: "/client/payments",
          });
        }
      }

      return approved!;
    });

    return jsonOk({ payment: updated });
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

    const [existing] = await db
      .select()
      .from(schema.payments)
      .where(and(eq(schema.payments.id, id), eq(schema.payments.businessId, business.id)))
      .limit(1);

    if (!existing) return jsonError("Payment not found", 404);
    if (existing.status === "completed") {
      return jsonError(
        "Completed payments cannot be deleted directly to protect financial history.",
        400
      );
    }

    await db.delete(schema.payments).where(eq(schema.payments.id, existing.id));
    return jsonOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
