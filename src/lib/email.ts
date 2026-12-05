import nodemailer from "nodemailer";
import { getDb, schema, type AppDatabase } from "@/db";

export interface SendEmailInput {
  businessId?: string | null;
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export interface SendEmailResult {
  status: "delivered" | "not_configured" | "failed";
  providerMessageId?: string;
  error?: string;
}

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim() &&
      process.env.SMTP_FROM?.trim()
  );
}

export async function sendEmail(
  input: SendEmailInput,
  dbOverride?: AppDatabase
): Promise<SendEmailResult> {
  const db = dbOverride ?? getDb();

  if (!isSmtpConfigured()) {
    await db.insert(schema.emailLogs).values({
      businessId: input.businessId ?? null,
      toEmail: input.to,
      subject: input.subject,
      status: "not_configured",
      errorMessage: "SMTP credentials are not configured in environment.",
    });
    return {
      status: "not_configured",
      error: "SMTP is not configured. Configure SMTP_HOST, SMTP_USER, SMTP_PASS, and SMTP_FROM.",
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST!.trim(),
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: {
        user: process.env.SMTP_USER!.trim(),
        pass: process.env.SMTP_PASS!.trim(),
      },
    });

    const info = await transporter.sendMail({
      from: process.env.SMTP_FROM!.trim(),
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
    });

    await db.insert(schema.emailLogs).values({
      businessId: input.businessId ?? null,
      toEmail: input.to,
      subject: input.subject,
      status: "delivered",
    });

    return { status: "delivered", providerMessageId: info.messageId };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown SMTP error";
    await db.insert(schema.emailLogs).values({
      businessId: input.businessId ?? null,
      toEmail: input.to,
      subject: input.subject,
      status: "failed",
      errorMessage: message,
    });
    return { status: "failed", error: message };
  }
}
