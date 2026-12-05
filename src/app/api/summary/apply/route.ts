import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { generateToken, hashToken } from "@/lib/crypto";
import { computeInvoiceTotals, formatInvoiceNumber } from "@/lib/finance";
import { handleApiError, jsonOk } from "@/lib/api";

const applyClientSchema = z.object({
  matchedClientId: z.string().uuid().nullable().optional(),
  clientName: z.string().min(1).max(200),
  companyName: z.string().max(200).nullable().optional(),
  email: z.string().email().nullable().optional().or(z.literal("")),
  phone: z.string().max(40).nullable().optional(),
  currency: z.string().min(3).max(10).default("USD"),
  projectTitle: z.string().max(200).nullable().optional(),
  createProject: z.boolean().optional(),
  dueDate: z.string().nullable().optional(),
  notes: z.string().optional(),
  action: z.enum(["create_invoice", "create_estimate", "create_project", "save_client_only"]),
  lineItems: z
    .array(
      z.object({
        description: z.string().min(1),
        quantity: z.union([z.number(), z.string()]),
        unitPrice: z.union([z.number(), z.string()]),
        taxRate: z.union([z.number(), z.string()]).optional(),
      })
    )
    .default([]),
  expenses: z
    .array(
      z.object({
        description: z.string().min(1),
        amount: z.union([z.number(), z.string()]),
        category: z.string().optional(),
      })
    )
    .default([]),
});

const applySchema = z.object({
  businessId: z.string().uuid(),
  clients: z.array(applyClientSchema).min(1),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = applySchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

    const applied = await db.transaction(async (tx) => {
      let nextInvSeq = business.nextInvoiceSequence;
      let nextEstSeq = business.nextEstimateSequence;
      const results: Array<{
        clientId: string;
        clientName: string;
        createdNewClient: boolean;
        projectId: string | null;
        invoiceId: string | null;
        invoiceNumber: string | null;
        estimateId: string | null;
        estimateNumber: string | null;
        expenseCount: number;
      }> = [];

      for (const entry of input.clients) {
        let clientId = entry.matchedClientId || null;
        let createdNewClient = false;

        if (clientId) {
          const [existing] = await tx
            .select()
            .from(schema.clients)
            .where(and(eq(schema.clients.id, clientId), eq(schema.clients.businessId, business.id)))
            .limit(1);
          if (!existing) {
            clientId = null;
          } else if (entry.notes?.trim()) {
            const combinedNotes = [existing.notes, entry.notes.trim()].filter(Boolean).join("\n\n");
            await tx
              .update(schema.clients)
              .set({ notes: combinedNotes, updatedAt: new Date() })
              .where(eq(schema.clients.id, existing.id));
          }
        }

        if (!clientId) {
          const portalToken = generateToken(24);
          const [createdClient] = await tx
            .insert(schema.clients)
            .values({
              businessId: business.id,
              name: entry.clientName.trim(),
              companyName: entry.companyName?.trim() || null,
              email: entry.email?.trim() || null,
              phone: entry.phone?.trim() || null,
              currency: entry.currency.toUpperCase(),
              notes: entry.notes?.trim() || null,
              portalTokenHash: hashToken(portalToken),
            })
            .returning();
          clientId = createdClient!.id;
          createdNewClient = true;
        }

        let projectId: string | null = null;
        if (
          entry.projectTitle?.trim() &&
          (entry.action === "create_project" || entry.createProject)
        ) {
          const [proj] = await tx
            .insert(schema.projects)
            .values({
              businessId: business.id,
              clientId,
              name: entry.projectTitle.trim(),
              description: entry.notes?.trim() || null,
              status: "active",
              startDate: new Date(),
              deadline: entry.dueDate ? new Date(entry.dueDate) : null,
            })
            .returning();
          projectId = proj!.id;
        }

        let invoiceId: string | null = null;
        let invoiceNumber: string | null = null;
        let estimateId: string | null = null;
        let estimateNumber: string | null = null;

        if (entry.action === "create_invoice" && entry.lineItems.length > 0) {
          const totals = computeInvoiceTotals({
            items: entry.lineItems.map((li) => ({
              description: li.description,
              quantity: li.quantity,
              unitPrice: li.unitPrice,
              taxRate: li.taxRate ?? business.defaultTaxRate ?? "0",
            })),
            amountPaid: "0",
          });
          const issueDate = new Date();
          const dueDate = entry.dueDate
            ? new Date(entry.dueDate)
            : new Date(Date.now() + (business.defaultPaymentTermsDays ?? 14) * 86400000);
          invoiceNumber = formatInvoiceNumber(
            business.invoiceNumberFormat,
            business.invoicePrefix,
            nextInvSeq,
            issueDate
          );
          nextInvSeq += 1;
          const rawShareToken = generateToken(24);

          const [inv] = await tx
            .insert(schema.invoices)
            .values({
              businessId: business.id,
              clientId,
              invoiceNumber,
              title: entry.projectTitle?.trim() || null,
              status: "draft",
              issueDate,
              dueDate,
              currency: entry.currency.toUpperCase(),
              subtotal: totals.subtotal,
              discountTotal: totals.discountTotal,
              taxTotal: totals.taxTotal,
              grandTotal: totals.grandTotal,
              amountPaid: "0.0000",
              balanceDue: totals.grandTotal,
              paymentInstructions: business.defaultPaymentInstructions ?? null,
              paymentLinkUrl: `${appUrl}/portal/invoice/${rawShareToken}`,
              notes: entry.notes?.trim() || null,
              shareTokenHash: hashToken(rawShareToken),
            })
            .returning();
          invoiceId = inv!.id;

          await tx.insert(schema.invoiceItems).values(
            entry.lineItems.map((item, idx) => ({
              invoiceId: inv!.id,
              description: item.description,
              quantity: String(item.quantity),
              unitPrice: String(item.unitPrice),
              taxRate: String(item.taxRate ?? business.defaultTaxRate ?? "0"),
              lineSubtotal: totals.items[idx]!.lineSubtotal,
              lineTax: totals.items[idx]!.lineTax,
              lineTotal: totals.items[idx]!.lineTotal,
              sortOrder: idx,
            }))
          );
        } else if (entry.action === "create_estimate" && entry.lineItems.length > 0) {
          const totals = computeInvoiceTotals({
            items: entry.lineItems.map((li) => ({
              description: li.description,
              quantity: li.quantity,
              unitPrice: li.unitPrice,
              taxRate: li.taxRate ?? business.defaultTaxRate ?? "0",
            })),
            amountPaid: "0",
          });
          const issueDate = new Date();
          const expiresAt = entry.dueDate
            ? new Date(entry.dueDate)
            : new Date(Date.now() + 30 * 86400000);
          estimateNumber = `${business.estimatePrefix || "EST"}-${String(nextEstSeq).padStart(4, "0")}`;
          nextEstSeq += 1;
          const rawShareToken = generateToken(24);

          const [est] = await tx
            .insert(schema.estimates)
            .values({
              businessId: business.id,
              clientId,
              estimateNumber,
              title: entry.projectTitle?.trim() || null,
              status: "draft",
              issueDate,
              expiresAt,
              currency: entry.currency.toUpperCase(),
              subtotal: totals.subtotal,
              discountTotal: totals.discountTotal,
              taxTotal: totals.taxTotal,
              grandTotal: totals.grandTotal,
              notes: entry.notes?.trim() || null,
              shareTokenHash: hashToken(rawShareToken),
            })
            .returning();
          estimateId = est!.id;

          await tx.insert(schema.estimateItems).values(
            entry.lineItems.map((item, idx) => ({
              estimateId: est!.id,
              description: item.description,
              quantity: String(item.quantity),
              unitPrice: String(item.unitPrice),
              taxRate: String(item.taxRate ?? business.defaultTaxRate ?? "0"),
              lineSubtotal: totals.items[idx]!.lineSubtotal,
              lineTax: totals.items[idx]!.lineTax,
              lineTotal: totals.items[idx]!.lineTotal,
              sortOrder: idx,
            }))
          );
        }

        if (entry.expenses.length > 0) {
          await tx.insert(schema.expenses).values(
            entry.expenses.map((ex) => ({
              businessId: business.id,
              clientId,
              category: ex.category || "Project Expense",
              description: ex.description,
              amount: String(ex.amount),
              currency: entry.currency.toUpperCase(),
              expenseDate: new Date(),
              taxDeductible: true,
            }))
          );
        }

        results.push({
          clientId,
          clientName: entry.companyName || entry.clientName,
          createdNewClient,
          projectId,
          invoiceId,
          invoiceNumber,
          estimateId,
          estimateNumber,
          expenseCount: entry.expenses.length,
        });
      }

      if (nextInvSeq !== business.nextInvoiceSequence || nextEstSeq !== business.nextEstimateSequence) {
        await tx
          .update(schema.businesses)
          .set({
            nextInvoiceSequence: nextInvSeq,
            nextEstimateSequence: nextEstSeq,
            updatedAt: new Date(),
          })
          .where(eq(schema.businesses.id, business.id));
      }

      return results;
    });

    return jsonOk({ applied }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
