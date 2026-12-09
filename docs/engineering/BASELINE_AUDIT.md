# Baseline Audit — LedgerOS

- **Commit Baseline**: `810c534` (branch `ai/freelancer-financial-os`)
- **Framework**: Next.js `15.5.29` (App Router, React 19, TypeScript strict + `noUncheckedIndexedAccess`)
- **Database**: Drizzle ORM (`0.38.x`) with dual driver support: PGlite (`.pglite` for local/test) and PostgreSQL (`pg` Pool for Supabase production).
- **Financial Arithmetic**: `decimal.js` across `src/lib/finance.ts` (zero floating-point authoritative totals).
- **Baseline Checks**:
  - `npx tsc --noEmit`: Passed (0 errors)
  - `npx vitest run`: Passed (4 test files, 15/15 tests)
