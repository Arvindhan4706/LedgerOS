import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import Decimal from "decimal.js";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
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

    const [client] = await db
      .select()
      .from(schema.clients)
      .where(and(eq(schema.clients.id, id), eq(schema.clients.businessId, businessId)))
      .limit(1);

    if (!client) return jsonError("Client not found", 404);

    const [clientInvoices, clientEstimates, clientPayments] = await Promise.all([
      db
        .select()
        .from(schema.invoices)
        .where(and(eq(schema.invoices.clientId, client.id), eq(schema.invoices.businessId, businessId)))
        .orderBy(desc(schema.invoices.issueDate)),
      db
        .select()
        .from(schema.estimates)
        .where(and(eq(schema.estimates.clientId, client.id), eq(schema.estimates.businessId, businessId)))
        .orderBy(desc(schema.estimates.issueDate)),
      db
        .select()
        .from(schema.payments)
        .where(and(eq(schema.payments.clientId, client.id), eq(schema.payments.businessId, businessId)))
        .orderBy(desc(schema.payments.paidAt)),
    ]);

    let totalInvoiced = new Decimal(0);
    let totalReceived = new Decimal(0);
    let outstanding = new Decimal(0);
    let overdue = new Decimal(0);
    const now = new Date();

    for (const inv of clientInvoices) {
      if (["cancelled", "void", "draft"].includes(inv.status)) continue;
      totalInvoiced = totalInvoiced.plus(inv.grandTotal);
      totalReceived = totalReceived.plus(inv.amountPaid);
      outstanding = outstanding.plus(inv.balanceDue);
      if (inv.status === "overdue" || (new Date(inv.dueDate) < now && Number(inv.balanceDue) > 0)) {
        overdue = overdue.plus(inv.balanceDue);
      }
    }

    return jsonOk({
      client,
      invoices: clientInvoices,
      estimates: clientEstimates,
      payments: clientPayments,
      metrics: {
        totalInvoiced: totalInvoiced.toFixed(2),
        totalReceived: totalReceived.toFixed(2),
        outstandingBalance: outstanding.toFixed(2),
        overdueAmount: overdue.toFixed(2),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const updateClientSchema = z.object({
  businessId: z.string().uuid(),
  name: z.string().min(1).max(200).optional(),
  companyName: z.string().max(200).nullable().optional(),
  email: z.string().email().nullable().optional().or(z.literal("")),
  phone: z.string().max(40).nullable().optional(),
  address: z.string().nullable().optional(),
  taxId: z.string().max(100).nullable().optional(),
  currency: z.string().max(10).nullable().optional(),
  notes: z.string().nullable().optional(),
  status: z.enum(["active", "archived"]).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const input = updateClientSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const [updated] = await db
      .update(schema.clients)
      .set({
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.companyName !== undefined ? { companyName: input.companyName } : {}),
        ...(input.email !== undefined ? { email: input.email || null } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.taxId !== undefined ? { taxId: input.taxId } : {}),
        ...(input.currency !== undefined ? { currency: input.currency?.toUpperCase() || null } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(schema.clients.id, id), eq(schema.clients.businessId, business.id)))
      .returning();

    if (!updated) return jsonError("Client not found", 404);
    return jsonOk({ client: updated });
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

    const existingInvoices = await db
      .select({ id: schema.invoices.id })
      .from(schema.invoices)
      .where(and(eq(schema.invoices.clientId, id), eq(schema.invoices.businessId, business.id)))
      .limit(1);

    if (existingInvoices.length > 0) {
      await db
        .update(schema.clients)
        .set({ status: "archived", updatedAt: new Date() })
        .where(and(eq(schema.clients.id, id), eq(schema.clients.businessId, business.id)));
      return jsonOk({ archived: true });
    }

    await db
      .delete(schema.clients)
      .where(and(eq(schema.clients.id, id), eq(schema.clients.businessId, business.id)));
    return jsonOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
