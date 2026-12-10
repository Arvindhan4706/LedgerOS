import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureDbReady, schema } from "@/db";
import {
  requireBusinessAccess,
  requireClientPortalAccess,
  requireProjectParticipant,
  AuthError,
} from "@/lib/auth";
import { eq } from "drizzle-orm";

describe("Multi-User Authorization & Tenant Isolation Security Audit", () => {
  let tempDir: string;
  let db: Awaited<ReturnType<typeof ensureDbReady>>;

  let ownerAId: string;
  let ownerBId: string;
  let businessAId: string;
  let businessBId: string;
  let clientAId: string;
  let clientBId: string;
  let userClientAId: string;
  let userClientBId: string;
  let projectAId: string;
  let projectBId: string;

  beforeAll(async () => {
    tempDir = mkdtempSync(join(tmpdir(), "ledgeros-iso-"));
    process.env.PGLITE_DATA_DIR = tempDir;
    db = await ensureDbReady();

    const [oA] = await db
      .insert(schema.users)
      .values({ email: "owner-a@test.local", passwordHash: "x", fullName: "Owner A", role: "owner" })
      .returning();
    ownerAId = oA!.id;

    const [oB] = await db
      .insert(schema.users)
      .values({ email: "owner-b@test.local", passwordHash: "x", fullName: "Owner B", role: "owner" })
      .returning();
    ownerBId = oB!.id;

    const [bA] = await db
      .insert(schema.businesses)
      .values({ userId: ownerAId, name: "Studio A", defaultCurrency: "INR" })
      .returning();
    businessAId = bA!.id;

    const [bB] = await db
      .insert(schema.businesses)
      .values({ userId: ownerBId, name: "Studio B", defaultCurrency: "INR" })
      .returning();
    businessBId = bB!.id;

    const [cA] = await db
      .insert(schema.clients)
      .values({ businessId: businessAId, name: "Client A", email: "ca@test.local", portalEnabled: true })
      .returning();
    clientAId = cA!.id;

    const [cB] = await db
      .insert(schema.clients)
      .values({ businessId: businessAId, name: "Client B", email: "cb@test.local", portalEnabled: true })
      .returning();
    clientBId = cB!.id;

    const [ucA] = await db
      .insert(schema.users)
      .values({ email: "ca@test.local", passwordHash: "x", fullName: "Client A", role: "client", clientId: clientAId })
      .returning();
    userClientAId = ucA!.id;

    const [ucB] = await db
      .insert(schema.users)
      .values({ email: "cb@test.local", passwordHash: "x", fullName: "Client B", role: "client", clientId: clientBId })
      .returning();
    userClientBId = ucB!.id;

    const [pA] = await db
      .insert(schema.projects)
      .values({ businessId: businessAId, clientId: clientAId, name: "Project A", status: "active" })
      .returning();
    projectAId = pA!.id;

    const [pB] = await db
      .insert(schema.projects)
      .values({ businessId: businessAId, clientId: clientBId, name: "Project B", status: "active" })
      .returning();
    projectBId = pB!.id;
  }, 120_000);

  afterAll(async () => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  it("enforces strict owner cross-tenant isolation", async () => {
    const resA = await requireBusinessAccess(businessAId, { userId: ownerAId, db: db as never });
    expect(resA.business.id).toBe(businessAId);

    await expect(
      requireBusinessAccess(businessBId, { userId: ownerAId, db: db as never })
    ).rejects.toThrow(AuthError);

    await expect(
      requireBusinessAccess(businessAId, { userId: ownerBId, db: db as never })
    ).rejects.toThrow(AuthError);
  });

  it("blocks client sessions from owner-only business access", async () => {
    await expect(
      requireBusinessAccess(businessAId, { userId: userClientAId, db: db as never })
    ).rejects.toThrow(AuthError);
    await expect(
      requireBusinessAccess(businessAId, { userId: userClientBId, db: db as never })
    ).rejects.toThrow(AuthError);
  });

  it("enforces strict Client A vs Client B project isolation", async () => {
    const pA = await requireProjectParticipant(projectAId, { userId: userClientAId, db: db as never });
    expect(pA.project.id).toBe(projectAId);

    // Client A cannot access Client B's project
    await expect(
      requireProjectParticipant(projectBId, { userId: userClientAId, db: db as never })
    ).rejects.toThrow(AuthError);

    // Client B cannot access Client A's project
    await expect(
      requireProjectParticipant(projectAId, { userId: userClientBId, db: db as never })
    ).rejects.toThrow(AuthError);
  });

  it("scopes requireClientPortalAccess strictly to the authenticated client", async () => {
    const ctxA = await requireClientPortalAccess({ userId: userClientAId, db: db as never });
    expect(ctxA.client.id).toBe(clientAId);

    const ctxB = await requireClientPortalAccess({ userId: userClientBId, db: db as never });
    expect(ctxB.client.id).toBe(clientBId);

    // Owner cannot masquerade as a client portal user
    await expect(
      requireClientPortalAccess({ userId: ownerAId, db: db as never })
    ).rejects.toThrow(AuthError);
  });

  it("verifies foreign-key ownership of client records", async () => {
    const [invA] = await db
      .select()
      .from(schema.clients)
      .where(eq(schema.clients.id, clientAId));
    expect(invA?.businessId).toBe(businessAId);
  });
});
