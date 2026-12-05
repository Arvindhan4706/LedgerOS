import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { hashToken } from "@/lib/crypto";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const tokenHash = hashToken(token);
    const db = getDb();

    // Check invoice share link first
    const [invoice] = await db
      .select()
      .from(schema.invoices)
      .where(eq(schema.invoices.shareTokenHash, tokenHash))
      .limit(1);

    if (invoice) {
      if (invoice.status === "sent") {
        await db
          .update(schema.invoices)
          .set({ status: "viewed", viewedAt: new Date() })
          .where(eq(schema.invoices.id, invoice.id));
      }
      const [business] = await db
        .select({
          name: schema.businesses.name,
          email: schema.businesses.email,
          phone: schema.businesses.phone,
          website: schema.businesses.website,
        })
        .from(schema.businesses)
        .where(eq(schema.businesses.id, invoice.businessId))
        .limit(1);
      const [client] = await db
        .select({ name: schema.clients.name, companyName: schema.clients.companyName })
        .from(schema.clients)
        .where(eq(schema.clients.id, invoice.clientId))
        .limit(1);
      const items = await db
        .select()
        .from(schema.invoiceItems)
        .where(eq(schema.invoiceItems.invoiceId, invoice.id));

      return jsonOk({ type: "invoice", invoice, business, client, items });
    }

    // Check estimate share link
    const [estimate] = await db
      .select()
      .from(schema.estimates)
      .where(eq(schema.estimates.shareTokenHash, tokenHash))
      .limit(1);

    if (estimate) {
      if (estimate.status === "sent") {
        await db
          .update(schema.estimates)
          .set({ status: "viewed" })
          .where(eq(schema.estimates.id, estimate.id));
      }
      const [business] = await db
        .select({ name: schema.businesses.name, email: schema.businesses.email })
        .from(schema.businesses)
        .where(eq(schema.businesses.id, estimate.businessId))
        .limit(1);
      const items = await db
        .select()
        .from(schema.estimateItems)
        .where(eq(schema.estimateItems.estimateId, estimate.id));

      return jsonOk({ type: "estimate", estimate, business, items });
    }

    return jsonError("Invalid or expired portal link", 404);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const body = (await req.json()) as { action?: "accept_estimate" | "reject_estimate" };
    const tokenHash = hashToken(token);
    const db = getDb();

    const [estimate] = await db
      .select()
      .from(schema.estimates)
      .where(eq(schema.estimates.shareTokenHash, tokenHash))
      .limit(1);

    if (!estimate) return jsonError("Estimate not found", 404);
    if (!["sent", "viewed", "draft"].includes(estimate.status)) {
      return jsonError(`Estimate cannot be updated from status '${estimate.status}'`, 400);
    }

    const nextStatus = body.action === "reject_estimate" ? "rejected" : "accepted";
    const [updated] = await db
      .update(schema.estimates)
      .set({ status: nextStatus, updatedAt: new Date() })
      .where(eq(schema.estimates.id, estimate.id))
      .returning();

    return jsonOk({ estimate: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
