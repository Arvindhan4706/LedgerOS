# Known Issues & External Dependencies

1. **External Credentials**:
   - `SMTP_*`: Required for automated email delivery (invite links, invoice emails, overdue reminders).
   - `STRIPE_*` / `RAZORPAY_*` / `PAYPAL_*`: Required for live online payment webhooks.
   - `GEMINI_API_KEY`: Optional; built-in deterministic engines handle `/app/assistant` and `/app/summary` when absent.
2. **Vercel Filesystem**: Local `.pglite` and `storage/uploads/` are ephemeral on serverless; production uses `DB_DRIVER=postgres` (Supabase).
