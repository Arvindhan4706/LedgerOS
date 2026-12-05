# LedgerOS — Private Freelance Management & Client Collaboration Portal

A private, single-owner freelance management system with a secure, multi-client collaboration portal built with **Next.js (App Router)**, **React**, **TypeScript (strict)**, **Tailwind CSS**, **PostgreSQL / Drizzle ORM**, and **Decimal.js**.

## Two-Role Architecture
1. **Owner (`/app/...`)**: Private workspace for you alone—configured once via `/setup`.
   - **Overview, Calendar, Projects** (milestones, tasks, progress updates, versioned file sharing, client approvals & completion confirmation), **Clients** (with portal invitations & Client Statements), **Messages**, **Invoices** (PDF, email, payment link, WhatsApp share, cloning, quick invoice), **Estimates** (approval + 1-click convert), **Payments**, **Expenses**, **Income**, **Products & Services**, **Reports**, **Notifications**, **AI Assistant**, and **Settings / Data Backup**.
2. **Client Portal (`/client/...`)**: Restricted portal for invited clients (`/invite/[token]` -> `/login`).
   - Clients can view **only their own** assigned projects, progress updates, milestones (approve or request changes), tasks, project files (upload/download), private messages, estimates (approve/reject), invoices (view & download PDF), payments, notifications, and profile.
   - Clients can **never** access your expenses, financial reports, owner dashboard, or other clients' records.

## Setup & Verification
1. Copy `.env.example` to `.env.local` and set `SESSION_SECRET`.
2. Run `pnpm install`
3. Run `pnpm typecheck && pnpm test`
4. Run `pnpm dev` and visit `/setup` to configure your single Owner account.
