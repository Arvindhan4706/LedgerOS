import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite, PgliteDatabase } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { drizzle as drizzlePg, NodePgDatabase } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { Pool } from "pg";
import bcrypt from "bcryptjs";
import * as schema from "./schema";
import fs from "node:fs";
import path from "node:path";

export type AppDatabase = PgliteDatabase<typeof schema> | NodePgDatabase<typeof schema>;

declare global {
  // eslint-disable-next-line no-var
  var __ledgerDb: AppDatabase | undefined;
  // eslint-disable-next-line no-var
  var __ledgerPglite: PGlite | undefined;
  // eslint-disable-next-line no-var
  var __ledgerPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __ledgerMigratedPromise: Promise<void> | undefined;
  var __ledgerCompatibilityPromise: Promise<void> | undefined;
  // eslint-disable-next-line no-var
  var __ledgerCompatibilityVersion: number | undefined;
  // eslint-disable-next-line no-var
  var __ledgerOwnerSeeded: boolean | undefined;
}

export function getDb(): AppDatabase {
  if (globalThis.__ledgerDb) {
    return globalThis.__ledgerDb;
  }

  const databaseUrl = process.env.DATABASE_URL?.trim();
  const driver = (process.env.DB_DRIVER?.trim() || (databaseUrl ? "pg" : "pglite")).toLowerCase();

  if ((driver === "pg" || driver === "postgres") && databaseUrl) {
    const pool = new Pool({
      connectionString: databaseUrl,
      ssl: databaseUrl.includes("supabase.com") ? { rejectUnauthorized: false } : undefined,
      max: 15,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 30000,
      keepAlive: true,
    });
    pool.on("error", (err) => {
      console.error("[pg pool error]", err.message);
    });
    globalThis.__ledgerPool = pool;
    const db = drizzlePg(pool, { schema });
    globalThis.__ledgerDb = db;
    return db;
  }

  const dataDir = process.env.PGLITE_DATA_DIR?.trim() || ".pglite";
  const resolvedDir = dataDir === "memory://" ? undefined : path.resolve(process.cwd(), dataDir);
  if (resolvedDir && !fs.existsSync(resolvedDir)) {
    fs.mkdirSync(resolvedDir, { recursive: true });
  }

  const client = resolvedDir ? new PGlite(resolvedDir) : new PGlite();
  globalThis.__ledgerPglite = client;
  const db = drizzlePglite(client, { schema });
  globalThis.__ledgerDb = db;
  return db;
}

export async function ensureDbReady(): Promise<AppDatabase> {
  const db = getDb();
  if (globalThis.__ledgerPglite && !globalThis.__ledgerMigratedPromise) {
    const migrationsFolder = path.resolve(process.cwd(), "drizzle");
    globalThis.__ledgerMigratedPromise = migratePglite(
      db as PgliteDatabase<typeof schema>,
      { migrationsFolder }
    ).catch((err) => {
      globalThis.__ledgerMigratedPromise = undefined;
      throw err;
    });
  }
  if (globalThis.__ledgerMigratedPromise) {
    await globalThis.__ledgerMigratedPromise;
  }
  if (!globalThis.__ledgerCompatibilityPromise || globalThis.__ledgerCompatibilityVersion !== 4) {
    globalThis.__ledgerCompatibilityVersion = 4;
    globalThis.__ledgerCompatibilityPromise = ensureCompatibilitySchema(db).catch((err) => {
      globalThis.__ledgerCompatibilityPromise = undefined;
      throw err;
    });
  }
  await globalThis.__ledgerCompatibilityPromise;
  if (!globalThis.__ledgerOwnerSeeded) {
    await ensureEnvOwnerSeeded(db);
  }
  return db;
}

// Older Supabase databases can have a migration journal that already contains
// the project-links migration while the table itself is missing. Keep startup
// compatible and repair that partial state safely.
async function ensureCompatibilitySchema(db: AppDatabase) {
  await (db as any).execute(sql`
    CREATE TABLE IF NOT EXISTS "project_links" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "project_id" uuid NOT NULL REFERENCES "projects"("id") ON DELETE cascade,
      "added_by_user_id" uuid REFERENCES "users"("id") ON DELETE set null,
      "title" varchar(200) NOT NULL,
      "url" text NOT NULL,
      "client_visible" boolean DEFAULT true NOT NULL,
      "client_details_visible" boolean DEFAULT false NOT NULL,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL
    )
  `);
  await Promise.all([
    (db as any).execute(sql`
      CREATE INDEX IF NOT EXISTS "project_links_project_idx" ON "project_links" ("project_id")
    `),
    (db as any).execute(sql`
      ALTER TABLE "project_links" ADD COLUMN IF NOT EXISTS "client_details_visible" boolean DEFAULT false NOT NULL
    `),
    (db as any).execute(sql`
      CREATE TABLE IF NOT EXISTS "personal_transactions" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "business_id" uuid NOT NULL REFERENCES "businesses"("id") ON DELETE cascade,
        "type" varchar(16) NOT NULL,
        "category" varchar(80) NOT NULL,
        "title" varchar(200) NOT NULL,
        "amount" numeric(18, 4) NOT NULL,
        "currency" varchar(10) NOT NULL,
        "payment_method" varchar(40),
        "tx_date" timestamp with time zone NOT NULL,
        "notes" text,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL,
        "updated_at" timestamp with time zone DEFAULT now() NOT NULL
      )
    `),
  ]);
  await Promise.all([
    (db as any).execute(sql`
      CREATE INDEX IF NOT EXISTS "personal_tx_business_date_idx" ON "personal_transactions" ("business_id", "tx_date")
    `),
    (db as any).execute(sql`
      CREATE INDEX IF NOT EXISTS "personal_tx_business_type_idx" ON "personal_transactions" ("business_id", "type")
    `),
    (db as any).execute(sql`
      ALTER TABLE "personal_transactions" ADD COLUMN IF NOT EXISTS "tags" varchar(240)
    `),
    (db as any).execute(sql`
      ALTER TABLE "personal_transactions" ADD COLUMN IF NOT EXISTS "is_recurring" boolean DEFAULT false NOT NULL
    `),
    (db as any).execute(sql`
      ALTER TABLE "personal_transactions" ADD COLUMN IF NOT EXISTS "recurrence" varchar(16)
    `),
    (db as any).execute(sql`
      ALTER TABLE "personal_transactions" ADD COLUMN IF NOT EXISTS "next_due_date" timestamp with time zone
    `),
    (db as any).execute(sql`
      ALTER TABLE "personal_transactions" ADD COLUMN IF NOT EXISTS "auto_generated" boolean DEFAULT false NOT NULL
    `),
    (db as any).execute(sql`
      CREATE TABLE IF NOT EXISTS "personal_tracker_settings" (
        "business_id" uuid PRIMARY KEY NOT NULL REFERENCES "businesses"("id") ON DELETE cascade,
        "monthly_budget" numeric(18, 4) DEFAULT '0' NOT NULL,
        "savings_target_pct" numeric(5, 2) DEFAULT '30' NOT NULL,
        "include_manual_income" boolean DEFAULT true NOT NULL,
        "auto_run_recurring" boolean DEFAULT true NOT NULL,
        "updated_at" timestamp with time zone DEFAULT now() NOT NULL
      )
    `),
  ]);
}

async function ensureEnvOwnerSeeded(db: AppDatabase) {
  const ownerEmail = process.env.OWNER_EMAIL?.trim().toLowerCase();
  const ownerPassword = process.env.OWNER_PASSWORD;
  if (!ownerEmail || !ownerPassword) {
    globalThis.__ledgerOwnerSeeded = true;
    return;
  }

  const [existingOwner] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.role, "owner"))
    .limit(1);

  if (!existingOwner) {
    const passwordHash = await bcrypt.hash(ownerPassword, 12);
    await db.insert(schema.users).values({
      email: ownerEmail,
      passwordHash,
      fullName: process.env.OWNER_NAME?.trim() || "Owner",
      role: "owner",
    });
  }
  globalThis.__ledgerOwnerSeeded = true;
}

export async function createTestDb(): Promise<{ db: PgliteDatabase<typeof schema>; client: PGlite }> {
  const client = new PGlite();
  const db = drizzlePglite(client, { schema });
  return { db, client };
}

export { schema };
