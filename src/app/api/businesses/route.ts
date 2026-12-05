import { z } from "zod";
import { eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const createBusinessSchema = z.object({
  name: z.string().min(1).max(200),
  ownerName: z.string().max(200).optional(),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().max(40).optional(),
  website: z.string().max(255).optional(),
  address: z.string().optional(),
  country: z.string().max(80).optional(),
  defaultCurrency: z.string().min(3).max(10),
  taxLabel: z.string().max(64).optional(),
  defaultTaxRate: z.union([z.number(), z.string()]).optional(),
  taxRegistrationNumber: z.string().max(100).optional(),
  invoiceNumberFormat: z.string().max(80).optional(),
  invoicePrefix: z.string().max(32).optional(),
  defaultPaymentTermsDays: z.number().int().min(0).max(365).optional(),
  completeOnboarding: z.boolean().optional(),
});

export async function GET() {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return jsonError("Unauthorized", 401);
    return jsonOk({ activeBusiness: ctx.activeBusiness });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return jsonError("Unauthorized", 401);
    if (ctx.user.role !== "owner") return jsonError("Forbidden: Owner access required", 403);

    const body = await req.json();
    const input = createBusinessSchema.parse(body);
    const db = await ensureDbReady();

    if (ctx.activeBusiness) {
      const [updated] = await db
        .update(schema.businesses)
        .set({
          name: input.name.trim(),
          ownerName: input.ownerName?.trim() || null,
          email: input.email?.trim() || null,
          phone: input.phone?.trim() || null,
          website: input.website?.trim() || null,
          address: input.address?.trim() || null,
          country: input.country?.trim() || null,
          defaultCurrency: input.defaultCurrency.toUpperCase(),
          taxLabel: input.taxLabel?.trim() || null,
          defaultTaxRate: input.defaultTaxRate ? String(input.defaultTaxRate) : null,
          taxRegistrationNumber: input.taxRegistrationNumber?.trim() || null,
          invoiceNumberFormat: input.invoiceNumberFormat?.trim() || null,
          invoicePrefix: input.invoicePrefix?.trim() || null,
          defaultPaymentTermsDays: input.defaultPaymentTermsDays ?? null,
          updatedAt: new Date(),
        })
        .where(eq(schema.businesses.id, ctx.activeBusiness.id))
        .returning();
      return jsonOk({ business: updated }, 200);
    }

    const [created] = await db
      .insert(schema.businesses)
      .values({
        userId: ctx.user.id,
        name: input.name.trim(),
        ownerName: input.ownerName?.trim() || null,
        email: input.email?.trim() || null,
        phone: input.phone?.trim() || null,
        website: input.website?.trim() || null,
        address: input.address?.trim() || null,
        country: input.country?.trim() || null,
        defaultCurrency: input.defaultCurrency.toUpperCase(),
        taxLabel: input.taxLabel?.trim() || null,
        defaultTaxRate: input.defaultTaxRate ? String(input.defaultTaxRate) : null,
        taxRegistrationNumber: input.taxRegistrationNumber?.trim() || null,
        invoiceNumberFormat: input.invoiceNumberFormat?.trim() || null,
        invoicePrefix: input.invoicePrefix?.trim() || null,
        defaultPaymentTermsDays: input.defaultPaymentTermsDays ?? null,
      })
      .returning();

    if (input.completeOnboarding && !ctx.user.onboardingCompletedAt) {
      await db
        .update(schema.users)
        .set({ onboardingCompletedAt: new Date(), updatedAt: new Date() })
        .where(eq(schema.users.id, ctx.user.id));
    }

    return jsonOk({ business: created }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
