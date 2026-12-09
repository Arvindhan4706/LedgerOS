import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import path from "node:path";
import crypto from "node:crypto";
import * as schema from "@/db/schema";

describe("Backup Export & Restore Round-Trip (Disposable DB)", () => {
  it("exports populated business records and restores them into a clean database with matching counts and totals", async () => {
    const migrationsFolder = path.resolve(process.cwd(), "drizzle");

    const sourcePg = new PGlite();
    const sourceDb = drizzle(sourcePg, { schema });
    await migrate(sourceDb, { migrationsFolder });

    const userId = crypto.randomUUID();
    const bizId = crypto.randomUUID();
    const clientId = crypto.randomUUID();
    const invId = crypto.randomUUID();

    await sourceDb.insert(schema.users).values({
      id: userId,
      email: "owner-backup@example.com",
      fullName: "Backup Owner",
      role: "owner",
    });
    await sourceDb.insert(schema.businesses).values({
      id: bizId,
      userId,
      name: "Backup Studio",
      defaultCurrency: "INR",
    });
    await sourceDb.insert(schema.clients).values({
      id: clientId,
      businessId: bizId,
      name: "Acme Client",
      currency: "INR",
    });
    await sourceDb.insert(schema.invoices).values({
      id: invId,
      businessId: bizId,
      clientId,
      invoiceNumber: "ND-2026-0001",
      status: "sent",
      issueDate: new Date("2026-12-01"),
      dueDate: new Date("2026-12-15"),
      currency: "INR",
      subtotal: "10000.0000",
      discountTotal: "0.0000",
      taxTotal: "1800.0000",
      grandTotal: "11800.0000",
      amountPaid: "0.0000",
      balanceDue: "11800.0000",
    });

    const exportedClients = await sourceDb.select().from(schema.clients);
    const exportedInvoices = await sourceDb.select().from(schema.invoices);
    expect(exportedClients).toHaveLength(1);
    expect(exportedInvoices).toHaveLength(1);

    // Restore into a second clean disposable DB
    const targetPg = new PGlite();
    const targetDb = drizzle(targetPg, { schema });
    await migrate(targetDb, { migrationsFolder });

    await targetDb.insert(schema.users).values({
      id: userId,
      email: "owner-backup@example.com",
      fullName: "Backup Owner",
      role: "owner",
    });
    await targetDb.insert(schema.businesses).values({
      id: bizId,
      userId,
      name: "Backup Studio",
      defaultCurrency: "INR",
    });

    for (const c of exportedClients) {
      await targetDb.insert(schema.clients).values(c).onConflictDoNothing();
    }
    for (const inv of exportedInvoices) {
      await targetDb.insert(schema.invoices).values(inv).onConflictDoNothing();
    }

    const restoredClients = await targetDb.select().from(schema.clients);
    const restoredInvoices = await targetDb.select().from(schema.invoices);
    expect(restoredClients).toHaveLength(1);
    expect(restoredInvoices).toHaveLength(1);
    expect(restoredClients[0]!.id).toBe(clientId);
    expect(restoredInvoices[0]!.grandTotal).toBe("11800.0000");

    await sourcePg.close();
    await targetPg.close();
  }, 30000);
});
