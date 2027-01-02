import { z } from "zod";
import { eq } from "drizzle-orm";
import { ensureDbReady, schema } from "@/db";
import { clearSessionCookies, getAuthContext } from "@/lib/auth";
import { verifyPassword } from "@/lib/crypto";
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
    if (ctx.user.role === "owner" && biz) {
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
      user: { id: ctx.user.id, email: ctx.user.email, fullName: ctx.user.fullName, role: ctx.user.role },
      ...(ctx.user.role === "owner" ? { business: biz } : {}),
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

export async function DELETE(req: Request) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return jsonError("Unauthorized", 401);

    let currentPassword: string | undefined;
    try {
      const text = await req.text();
      if (text.trim()) {
        const parsed = JSON.parse(text) as { currentPassword?: string };
        if (typeof parsed.currentPassword === "string") {
          currentPassword = parsed.currentPassword;
        }
      }
    } catch {
      return jsonError("Invalid request body", 400);
    }

    if (currentPassword !== undefined && ctx.user.passwordHash) {
      const valid = await verifyPassword(currentPassword, ctx.user.passwordHash);
      if (!valid) return jsonError("Password is incorrect. Account was not deleted.", 400);
    }

    const db = await ensureDbReady();
    await db.transaction(async (tx) => {
      // If a client deletes their login account, disable portal access on the client record
      // without destroying the owner's invoice/payment history.
      if (ctx.user.role === "client" && ctx.user.clientId) {
        await tx
          .update(schema.clients)
          .set({ portalEnabled: false, updatedAt: new Date() })
          .where(eq(schema.clients.id, ctx.user.clientId));
      }
      await tx.delete(schema.users).where(eq(schema.users.id, ctx.user.id));
    });
    await clearSessionCookies();
    return jsonOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
