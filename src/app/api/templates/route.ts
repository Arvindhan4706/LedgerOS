import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const templateSchema = z.object({
  businessId: z.string().uuid(),
  name: z.string().min(1).max(120),
  layoutType: z.enum(["modern", "classic", "minimal"]).default("modern"),
  primaryColor: z.string().max(16).default("#4338CA"),
  accentColor: z.string().max(16).default("#0F172A"),
  headerText: z.string().optional(),
  footerText: z.string().optional(),
  showLogo: z.boolean().default(true),
  isDefault: z.boolean().default(false),
});

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const businessId = url.searchParams.get("businessId");
    if (!businessId) return jsonOk({ templates: [] });

    await requireBusinessAccess(businessId);
    const db = await ensureDbReady();
    const templates = await db
      .select()
      .from(schema.invoiceTemplates)
      .where(eq(schema.invoiceTemplates.businessId, businessId))
      .orderBy(desc(schema.invoiceTemplates.createdAt));

    return jsonOk({ templates });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = templateSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const created = await db.transaction(async (tx) => {
      if (input.isDefault) {
        await tx
          .update(schema.invoiceTemplates)
          .set({ isDefault: false })
          .where(eq(schema.invoiceTemplates.businessId, business.id));
      }
      const [tpl] = await tx
        .insert(schema.invoiceTemplates)
        .values({
          businessId: business.id,
          name: input.name.trim(),
          layoutType: input.layoutType,
          primaryColor: input.primaryColor,
          accentColor: input.accentColor,
          headerText: input.headerText || null,
          footerText: input.footerText || null,
          showLogo: input.showLogo,
          isDefault: input.isDefault,
        })
        .returning();
      return tpl!;
    });

    return jsonOk({ template: created }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}

const patchTemplateSchema = z.object({
  id: z.string().uuid(),
  businessId: z.string().uuid(),
  name: z.string().min(1).max(120).optional(),
  layoutType: z.string().max(40).optional(),
  primaryColor: z.string().max(16).optional(),
  accentColor: z.string().max(16).optional(),
  headerText: z.string().max(1000).nullable().optional(),
  footerText: z.string().max(1000).nullable().optional(),
  showLogo: z.boolean().optional(),
  isDefault: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const input = patchTemplateSchema.parse(body);
    const { business } = await requireBusinessAccess(input.businessId);
    const db = await ensureDbReady();

    const updates: Record<string, unknown> = {};
    if (input.name !== undefined) updates.name = input.name.trim();
    if (input.layoutType !== undefined) updates.layoutType = input.layoutType;
    if (input.primaryColor !== undefined) updates.primaryColor = input.primaryColor;
    if (input.accentColor !== undefined) updates.accentColor = input.accentColor;
    if (input.headerText !== undefined) updates.headerText = input.headerText;
    if (input.footerText !== undefined) updates.footerText = input.footerText;
    if (input.showLogo !== undefined) updates.showLogo = input.showLogo;
    if (input.isDefault !== undefined) updates.isDefault = input.isDefault;

    const [updated] = await db
      .update(schema.invoiceTemplates)
      .set(updates)
      .where(and(eq(schema.invoiceTemplates.id, input.id), eq(schema.invoiceTemplates.businessId, business.id)))
      .returning();

    if (!updated) return jsonError("Template not found", 404);
    return jsonOk({ template: updated });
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

    await requireBusinessAccess(businessId);
    const db = await ensureDbReady();
    await db
      .delete(schema.invoiceTemplates)
      .where(and(eq(schema.invoiceTemplates.id, id), eq(schema.invoiceTemplates.businessId, businessId)));
    return jsonOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
