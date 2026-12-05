import { z } from "zod";
import { eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/api";

const updateBusinessSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  ownerName: z.string().max(200).nullable().optional(),
  brandColor: z.string().max(16).optional(),
  email: z.string().email().nullable().optional().or(z.literal("")),
  phone: z.string().max(40).nullable().optional(),
  website: z.string().max(255).nullable().optional(),
  address: z.string().nullable().optional(),
  country: z.string().max(80).nullable().optional(),
  defaultCurrency: z.string().min(3).max(10).optional(),
  taxLabel: z.string().max(64).nullable().optional(),
  defaultTaxRate: z.union([z.number(), z.string()]).nullable().optional(),
  taxRegistrationNumber: z.string().max(100).nullable().optional(),
  invoiceNumberFormat: z.string().max(80).nullable().optional(),
  invoicePrefix: z.string().max(32).nullable().optional(),
  estimatePrefix: z.string().max(32).nullable().optional(),
  defaultPaymentTermsDays: z.number().int().min(0).max(365).nullable().optional(),
  defaultPaymentInstructions: z.string().nullable().optional(),
  defaultInvoiceFooter: z.string().nullable().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { business } = await requireBusinessAccess(id);
    const body = await req.json();
    const input = updateBusinessSchema.parse(body);
    const db = await ensureDbReady();

    const { defaultTaxRate, defaultCurrency, ...rest } = input;

    const [updated] = await db
      .update(schema.businesses)
      .set({
        ...rest,
        ...(defaultTaxRate !== undefined
          ? { defaultTaxRate: defaultTaxRate === null || defaultTaxRate === "" ? null : String(defaultTaxRate) }
          : {}),
        ...(defaultCurrency ? { defaultCurrency: defaultCurrency.toUpperCase() } : {}),
        updatedAt: new Date(),
      })
      .where(eq(schema.businesses.id, business.id))
      .returning();

    return jsonOk({ business: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
