import { describe, it, expect, beforeAll } from "vitest";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { createTestDb, schema } from "@/db";
import { runMigrations } from "@/db/migrate";
import {
  createSession,
  getAuthContextFromToken,
  requireBusinessAccess,
  requireClientPortalAccess,
  requireProjectParticipant,
  checkLoginRateLimit,
  recordLoginAttempt,
} from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import { verifyRazorpayWebhookSignature, verifyStripeWebhookSignature } from "@/lib/integrations";
import { generateFinancialPdf } from "@/lib/pdf";

describe("Private Freelancer + Client Portal Migrations, Two-Role Isolation & PDF", () => {
  let db: Awaited<ReturnType<typeof createTestDb>>["db"];

  beforeAll(async () => {
    const created = await createTestDb();
    db = created.db;
    await runMigrations(db);
  }, 30000);

  it("hashes and verifies passwords", async () => {
    const hash = await hashPassword("SuperSecure!123");
    expect(await verifyPassword("SuperSecure!123", hash)).toBe(true);
    expect(await verifyPassword("WrongPassword", hash)).toBe(false);
  }, 15000);

  it("enforces strict two-role isolation between Owner, Client A, and Client B", async () => {
    const [owner] = await db
      .insert(schema.users)
      .values({ email: "owner@studio.local", fullName: "Freelance Owner", role: "owner" })
      .returning();

    const [biz] = await db
      .insert(schema.businesses)
      .values({
        userId: owner!.id,
        name: "My Freelance Studio",
        defaultCurrency: "USD",
      })
      .returning();

    const [clientA] = await db
      .insert(schema.clients)
      .values({ businessId: biz!.id, name: "Client A", email: "a@client.local" })
      .returning();
    const [clientB] = await db
      .insert(schema.clients)
      .values({ businessId: biz!.id, name: "Client B", email: "b@client.local" })
      .returning();

    const [userA] = await db
      .insert(schema.users)
      .values({
        email: "a@client.local",
        fullName: "Client A",
        role: "client",
        clientId: clientA!.id,
      })
      .returning();

    const [projA] = await db
      .insert(schema.projects)
      .values({ businessId: biz!.id, clientId: clientA!.id, name: "Project A" })
      .returning();
    const [projB] = await db
      .insert(schema.projects)
      .values({ businessId: biz!.id, clientId: clientB!.id, name: "Project B" })
      .returning();

    // Owner can access business & both projects
    const ownerBiz = await requireBusinessAccess(biz!.id, { userId: owner!.id, db });
    expect(ownerBiz.business.id).toBe(biz!.id);
    expect((await requireProjectParticipant(projB!.id, { userId: owner!.id, db })).role).toBe("owner");

    // Client A CANNOT access Owner's business endpoints (expenses, reports, etc.)
    await expect(
      requireBusinessAccess(biz!.id, { userId: userA!.id, db })
    ).rejects.toThrow(/Forbidden/);

    // Client A can access Project A, but is BLOCKED from Project B
    expect((await requireProjectParticipant(projA!.id, { userId: userA!.id, db })).role).toBe("client");
    await expect(
      requireProjectParticipant(projB!.id, { userId: userA!.id, db })
    ).rejects.toThrow(/Forbidden/);

    // Client A portal access resolves strictly to Client A
    const portal = await requireClientPortalAccess({ userId: userA!.id, db });
    expect(portal.client.id).toBe(clientA!.id);

    // Session creation & revocation
    const sess = await createSession(owner!.id, { db });
    const ctx = await getAuthContextFromToken(sess.token, db);
    expect(ctx?.user.role).toBe("owner");
    await db.update(schema.sessions).set({ revokedAt: new Date() }).where(eq(schema.sessions.id, sess.sessionId));
    expect(await getAuthContextFromToken(sess.token, db)).toBeNull();
  });

  it("enforces login brute-force rate limiting", async () => {
    const email = "ratelimit@example.com";
    for (let i = 0; i < 5; i++) {
      await recordLoginAttempt(email, "127.0.0.1", false, db);
    }
    const check = await checkLoginRateLimit(email, "127.0.0.1", db);
    expect(check.allowed).toBe(false);
  });

  it("verifies Razorpay and Stripe webhook HMAC signatures", () => {
    const payload = JSON.stringify({ event: "payment.captured" });
    const secret = "test_webhook_secret";
    const validSig = crypto.createHmac("sha256", secret).update(payload).digest("hex");
    expect(verifyRazorpayWebhookSignature(payload, validSig, secret)).toBe(true);
    expect(verifyRazorpayWebhookSignature(payload, "forged", secret)).toBe(false);

    const ts = "1700000000";
    const stripeSig = crypto.createHmac("sha256", secret).update(`${ts}.${payload}`).digest("hex");
    expect(verifyStripeWebhookSignature(payload, `t=${ts},v1=${stripeSig}`, secret)).toBe(true);
    expect(verifyStripeWebhookSignature(payload, `t=${ts},v1=deadbeef`, secret)).toBe(false);
  });

  it("generates a valid PDF binary", async () => {
    const pdf = await generateFinancialPdf({
      docType: "INVOICE",
      docNumber: "INV-2026-0001",
      status: "sent",
      issueDate: "2026-01-01",
      dueDate: "2026-01-15",
      currency: "USD",
      business: { name: "Test Studio" },
      client: { name: "Client Co" },
      items: [{ description: "Consulting", quantity: "2", unitPrice: "150", taxRate: "10", lineTotal: "330.00" }],
      subtotal: "300.00",
      discountTotal: "0.00",
      taxTotal: "30.00",
      grandTotal: "330.00",
      amountPaid: "0.00",
      balanceDue: "330.00",
    });
    expect(Buffer.from(pdf.slice(0, 5)).toString("utf8")).toBe("%PDF-");
  });
});
