# LedgerOS Baseline

- **Commit**: `810c534`
- **Runtime**: Node `v24.14.1`, pnpm `11.20.0`, Next.js `15.5.29`
- **TypeScript (`npx tsc --noEmit`)**: Passed (0 errors)
- **Vitest (`npx vitest run`)**: Passed (8 test files, 23/23 tests)
- **Database**: Dual-driver Drizzle ORM (`pglite` local + `pg` Pool Supabase)
- **Storage**: Supabase Private Storage (`SUPABASE_STORAGE_BUCKET`) + local `storage/uploads/` fallback
