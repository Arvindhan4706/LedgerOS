# LedgerOS Sitemap & Screen Architecture

- Stitch Project ID: `16916590776487709455`
- Generated Stitch Screens:
  1. `870c2cf93ce846a7845f51530bb660f1` — LedgerOS Main Dashboard
  2. `f3e0228c75e14abb948d43b5c68a17fe` — LedgerOS Invoice Creation Workspace
  3. `aec5daed2dd345b6a9414d68ab7d8fa3` — LedgerOS Client Profile & CRM
  4. `bf226eafbc1c4c6daa0c667753a7275e` — LedgerOS Analytics & Reports

## Application Modules
1. Public & Auth: `/`, `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`, `/legal/*`
2. Onboarding: `/onboarding` (multi-step dynamic business setup, skippable optional fields)
3. App Workspace (`/app/...`):
   - `/app` — Customizable Financial Dashboard (drag/reorder/hide widgets, date ranges, zero-state)
   - `/app/invoices` — Invoice List, Lifecycle, Bulk Actions
   - `/app/invoices/new` & `/app/invoices/[id]` — Split-pane Invoice Workspace, Live A4 Preview, PDF, Email, Share Link, Partial/Advance Payments, Credit Notes, Audit History
   - `/app/templates` — Drag-and-Drop / Custom Invoice Template Builder
   - `/app/estimates` & `/app/estimates/[id]` — Estimates & Quotations + Convert to Invoice
   - `/app/recurring` — Recurring Billing Schedules & Idempotent Job Runner
   - `/app/payments` — Payment Tracking, Allocations, Refunds, Gateway Config
   - `/app/clients` & `/app/clients/[id]` — Client CRM, Statements, Contacts, Addresses, Custom Fields
   - `/app/projects` & `/app/projects/[id]` — Projects, Milestones, Tasks, Profitability
   - `/app/time` — Server-timestamped Timer & Timesheets -> Invoice Line Items
   - `/app/expenses` — Expenses, Receipt Upload & OCR Review, CSV Import/Export
   - `/app/transactions` — Unified Transaction Ledger (anti-double-counting)
   - `/app/taxes` — Configurable Taxes & GST (CGST/SGST/IGST/UTGST, HSN/SAC, Place of Supply)
   - `/app/reports` — P&L, Cash Flow, Tax, Client/Project Profitability, Forecasting, CSV/XLSX/PDF Export
   - `/app/documents` — Private Financial Document Center
   - `/app/contracts` — Contract & Agreement Management
   - `/app/automations` — Configurable Trigger/Action Automation Engine
   - `/app/notifications` — Notification Center & Email Delivery Logs
   - `/app/assistant` — Opt-in AI Financial Assistant (grounded in real DB queries)
   - `/app/settings` — Profile, Business, Security/MFA/Sessions, Appearance, Currency, Custom Fields, Import/Export, Billing/Subscription
   - `/app/admin` — RBAC-gated Platform Admin (Users, Plans, Entitlements, Usage, Audit Logs)
4. Client Portal (`/portal/[token]`): Secure client-facing view for invoices, estimate approval, payments, and documents.
