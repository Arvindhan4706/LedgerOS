import { z } from "zod";
import { eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { clearSessionCookies, getAuthContext } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const updateProfileSchema = z.object({
  fullName: z.string().min(1).max(200).optional(),
  themePreference: z.enum(["light", "dark", "system"]).optional(),
  aiEnabled: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return jsonError("Unauthorized", 401);
    const body = await req.json();
    const input = updateProfileSchema.parse(body);
    const db = await ensureDbReady();
    const now = new Date();

    const [updated] = await db
      .update(schema.users)
      .set({
        ...(input.fullName !== undefined ? { fullName: input.fullName.trim() } : {}),
        ...(input.themePreference !== undefined ? { themePreference: input.themePreference } : {}),
        ...(input.aiEnabled !== undefined
          ? { aiEnabled: input.aiEnabled, aiConsentAt: input.aiEnabled ? now : null }
          : {}),
        updatedAt: now,
      })
      .where(eq(schema.users.id, ctx.user.id))
      .returning();

    return jsonOk({
      user: {
        id: updated!.id,
        email: updated!.email,
        fullName: updated!.fullName,
        themePreference: updated!.themePreference,
        aiEnabled: updated!.aiEnabled,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function GET() {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return jsonError("Unauthorized", 401);
    const db = await ensureDbReady();
    const biz = ctx.activeBusiness;

    let backupData: Record<string, unknown> = {};
    if (biz) {
      const [clients, products, notes, invoices, estimates, payments, expenses, income] =
        await Promise.all([
          db.select().from(schema.clients).where(eq(schema.clients.businessId, biz.id)),
          db.select().from(schema.productsServices).where(eq(schema.productsServices.businessId, biz.id)),
          db.select().from(schema.savedNotes).where(eq(schema.savedNotes.businessId, biz.id)),
          db.select().from(schema.invoices).where(eq(schema.invoices.businessId, biz.id)),
          db.select().from(schema.estimates).where(eq(schema.estimates.businessId, biz.id)),
          db.select().from(schema.payments).where(eq(schema.payments.businessId, biz.id)),
          db.select().from(schema.expenses).where(eq(schema.expenses.businessId, biz.id)),
          db.select().from(schema.incomeEntries).where(eq(schema.incomeEntries.businessId, biz.id)),
        ]);
      backupData = {
        clients,
        productsServices: products,
        savedNotes: notes,
        invoices,
        estimates,
        payments,
        expenses,
        incomeEntries: income,
      };
    }

    const exportPayload = {
      exportedAt: new Date().toISOString(),
      user: { id: ctx.user.id, email: ctx.user.email, fullName: ctx.user.fullName },
      business: biz,
      ...backupData,
    };

    return new Response(JSON.stringify(exportPayload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="ledgeros-complete-backup.json"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE() {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return jsonError("Unauthorized", 401);
    const db = await ensureDbReady();
    await db.delete(schema.users).where(eq(schema.users.id, ctx.user.id));
    await clearSessionCookies();
    return jsonOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
