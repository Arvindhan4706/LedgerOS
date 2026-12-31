import { z } from "zod";
import { and, eq } from "drizzle-orm";
import Decimal from "decimal.js";
import { ensureDbReady, schema } from "@/db";
import { requireClientPortalAccess } from "@/lib/auth";
import { hashToken } from "@/lib/crypto";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const checkoutSchema = z.object({
  provider: z.enum(["razorpay", "stripe"]),
  invoiceId: z.string().uuid().optional(),
  shareToken: z.string().min(10).optional(),
  amount: z.union([z.number(), z.string()]).optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = checkoutSchema.parse(body);
    const db = await ensureDbReady();

    let invoice: typeof schema.invoices.$inferSelect | undefined;
    let business: typeof schema.businesses.$inferSelect | undefined;
    let clientEmail: string | null = null;

    if (input.shareToken) {
      const tokenHash = hashToken(input.shareToken);
      const [inv] = await db
        .select()
        .from(schema.invoices)
        .where(eq(schema.invoices.shareTokenHash, tokenHash))
        .limit(1);
      if (!inv) return jsonError("Invalid or expired portal link", 404);
      invoice = inv;

      const [biz] = await db
        .select()
        .from(schema.businesses)
        .where(eq(schema.businesses.id, inv.businessId))
        .limit(1);
      business = biz;

      const [cli] = await db
        .select({ email: schema.clients.email })
        .from(schema.clients)
        .where(eq(schema.clients.id, inv.clientId))
        .limit(1);
      clientEmail = cli?.email ?? null;
    } else if (input.invoiceId) {
      const portal = await requireClientPortalAccess();
      const [inv] = await db
        .select()
        .from(schema.invoices)
        .where(
          and(
            eq(schema.invoices.id, input.invoiceId),
            eq(schema.invoices.clientId, portal.client.id),
            eq(schema.invoices.businessId, portal.business.id)
          )
        )
        .limit(1);
      if (!inv) return jsonError("Invoice not found", 404);
      invoice = inv;
      business = portal.business;
      clientEmail = portal.client.email ?? portal.user.email;
    } else {
      return jsonError("invoiceId or shareToken is required", 400);
    }

    if (!invoice || !business) return jsonError("Invoice not found", 404);
    if (["void", "cancelled", "paid"].includes(invoice.status)) {
      return jsonError(`Invoice cannot accept payments in status '${invoice.status}'`, 400);
    }

    const due = new Decimal(invoice.balanceDue);
    const amt = input.amount !== undefined ? new Decimal(input.amount) : due;
    if (!amt.isFinite() || amt.lte(0)) {
      return jsonError("Payment amount must be greater than zero", 400);
    }
    if (amt.gt(due)) {
      return jsonError(
        `Payment amount (${amt.toFixed(2)}) exceeds remaining balance due (${due.toFixed(2)})`,
        400
      );
    }

    const minorUnits = amt.mul(100).round().toNumber();
    const currency = invoice.currency.toUpperCase();

    if (input.provider === "razorpay") {
      const keyId = process.env.RAZORPAY_KEY_ID?.trim();
      const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
      if (!keyId || !keySecret) {
        return jsonError(
          "Razorpay is not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to enable automated checkout.",
          503
        );
      }

      const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
      const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          Authorization: `Basic ${authHeader}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: minorUnits,
          currency,
          receipt: invoice.invoiceNumber.slice(0, 40),
          notes: {
            invoiceId: invoice.id,
            businessId: business.id,
            invoiceNumber: invoice.invoiceNumber,
          },
        }),
      });

      const order = (await rzpRes.json().catch(() => ({}))) as {
        id?: string;
        amount?: number;
        currency?: string;
        error?: { description?: string };
      };

      if (!rzpRes.ok || !order.id) {
        return jsonError(order.error?.description || "Failed to create Razorpay order", 502);
      }

      return jsonOk({
        provider: "razorpay",
        keyId,
        orderId: order.id,
        amount: order.amount ?? minorUnits,
        currency: order.currency ?? currency,
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        businessName: business.name,
        clientEmail,
      });
    }

    // Stripe Checkout Session
    const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
    if (!stripeKey) {
      return jsonError(
        "Stripe is not configured yet. Add STRIPE_SECRET_KEY to enable automated card checkout.",
        503
      );
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const returnUrl = input.shareToken
      ? `${appUrl}/portal/invoice/${input.shareToken}?payment=success`
      : `${appUrl}/client/invoices?payment=success`;
    const cancelUrl = input.shareToken
      ? `${appUrl}/portal/invoice/${input.shareToken}?payment=cancelled`
      : `${appUrl}/client/invoices?payment=cancelled`;

    const params = new URLSearchParams();
    params.append("mode", "payment");
    params.append("success_url", returnUrl);
    params.append("cancel_url", cancelUrl);
    if (clientEmail) params.append("customer_email", clientEmail);
    params.append("line_items[0][quantity]", "1");
    params.append("line_items[0][price_data][currency]", currency.toLowerCase());
    params.append("line_items[0][price_data][unit_amount]", String(minorUnits));
    params.append(
      "line_items[0][price_data][product_data][name]",
      `Invoice ${invoice.invoiceNumber} — ${business.name}`
    );
    params.append("metadata[invoiceId]", invoice.id);
    params.append("metadata[businessId]", business.id);
    params.append("metadata[invoiceNumber]", invoice.invoiceNumber);

    const stripeRes = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });

    const session = (await stripeRes.json().catch(() => ({}))) as {
      id?: string;
      url?: string;
      error?: { message?: string };
    };

    if (!stripeRes.ok || !session.url) {
      return jsonError(session.error?.message || "Failed to create Stripe checkout session", 502);
    }

    return jsonOk({
      provider: "stripe",
      sessionId: session.id,
      checkoutUrl: session.url,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
