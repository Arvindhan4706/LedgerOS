# Security Audit — LedgerOS

- **Authentication**: Scrypt/bcrypt password hashing, HTTP-only session cookies, login rate-limiting (`login_attempts`), and owner approval gate on client invites.
- **Authorization**: `requireBusinessAccess()` (owner) and `requireClientPortalAccess()` (`clientId` scoping) enforced server-side on all protected API routes.
- **Validation**: Zod schemas on API inputs; parameterized Drizzle ORM queries preventing SQL injection.
- **Prototype Isolation**: `/api/client-portal/prototype/[linkId]` enforces `requireProjectParticipant()` + `clientVisible` and strips raw URLs from client API responses.
