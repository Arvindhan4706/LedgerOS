# Feature Matrix — LedgerOS

| Module | Status | Notes |
| --- | --- | --- |
| Owner Auth & Session Management | Implemented | Scrypt/bcrypt hashing, HTTP-only session cookies, login rate-limiting |
| Client Portal & Two-Role Isolation | Implemented | Strict `clientId` scoping, invite + owner approval workflow |
| Dashboard & Financial Analytics | Implemented | Real-time KPIs, monthly income/expense series, collection rate |
| Invoices (Create, Edit, PDF, Share) | Implemented | `Decimal.js` totals, `S.NO`, `Amount in Words`, WinAnsi-safe PDF, UPI pay link |
| Estimates & Auto-Convert | Implemented | Client acceptance auto-creates draft invoice + owner notification |
| Projects, Milestones, Tasks & Prototype | Implemented | Same-origin prototype proxy, `clientVisible` task/link controls, milestone-to-invoice |
| Payments, Income & Expenses | Implemented | Manual recording + Stripe/Razorpay webhook verification |
| Recurring Billing & Reminders | Implemented | Idempotent schedules + `/api/cron/reminders` |
| Summary Analyzer & AI Assistant | Implemented | Deterministic built-in engines + optional `GEMINI_API_KEY` |
| Email Delivery (SMTP) | Configurable | Uses `SMTP_*` env vars when configured |
