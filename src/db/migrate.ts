import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { getDb } from "./index";
import path from "node:path";

export async function runMigrations(targetDb?: ReturnType<typeof getDb>) {
  const db = targetDb ?? getDb();
  const migrationsFolder = path.resolve(process.cwd(), "drizzle");
  if ("$client" in db && db.$client && typeof (db.$client as { query?: unknown }).query === "function" && "exec" in (db.$client as object)) {
    await migratePglite(db as Parameters<typeof migratePglite>[0], { migrationsFolder });
  } else {
    await migratePg(db as Parameters<typeof migratePg>[0], { migrationsFolder });
  }
}

if (require.main === module) {
  runMigrations()
    .then(() => {
      console.log("Database migrations applied successfully.");
      process.exit(0);
    })
    .catch((err) => {
      console.error("Migration failed:", err);
      process.exit(1);
    });
}
