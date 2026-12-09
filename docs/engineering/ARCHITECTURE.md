# Architecture — LedgerOS

- **Frontend**: Next.js App Router (`src/app/app/**` for Owner Workspace, `src/app/client/**` for Client Portal, `src/app/portal/**` for token-scoped public links).
- **API Layer**: Route Handlers under `src/app/api/**` using Zod validation, `requireBusinessAccess()` (owner), `requireClientPortalAccess()` (client), and `requireProjectParticipant()`.
- **Database**: 29 PostgreSQL tables in `src/db/schema.ts` with Drizzle migrations in `drizzle/` and compatibility self-healing in `src/db/index.ts`.
- **Documents & Media**: `pdf-lib` (`src/lib/pdf.ts`) for PDF generation; `nodemailer` (`src/lib/email.ts`) for SMTP.
