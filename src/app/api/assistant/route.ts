import { z } from "zod";
import { eq } from "drizzle-orm";
import Decimal from "decimal.js";
import { ensureDbReady, schema } from "@/db";
import { requireBusinessAccess } from "@/lib/auth";
import { formatMoney } from "@/lib/finance";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const querySchema = z.object({
  businessId: z.string().uuid(),
  prompt: z.string().min(1).max(2000),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = querySchema.parse(body);
    const { user, business } = await requireBusinessAccess(input.businessId);

    if (!user.aiEnabled) {
      return jsonError(
        "AI Assistant is disabled. Enable AI consent to draft invoice descriptions, reminder emails, or view financial summaries.",
        403
      );
    }

    const db = await ensureDbReady();
    const [invList, expList, incList] = await Promise.all([
      db.select().from(schema.invoices).where(eq(schema.invoices.businessId, business.id)),
      db.select().from(schema.expenses).where(eq(schema.expenses.businessId, business.id)),
      db.select().from(schema.incomeEntries).where(eq(schema.incomeEntries.businessId, business.id)),
    ]);

    const currency = business.defaultCurrency || "";
    let totalInvoiced = new Decimal(0);
    let totalOverdue = new Decimal(0);
    for (const inv of invList) {
      if (["cancelled", "void", "draft"].includes(inv.status)) continue;
      totalInvoiced = totalInvoiced.plus(inv.grandTotal);
      if (inv.status === "overdue" || (new Date(inv.dueDate) < new Date() && Number(inv.balanceDue) > 0)) {
        totalOverdue = totalOverdue.plus(inv.balanceDue);
      }
    }
    const totalIncome = incList.reduce((acc, i) => acc.plus(i.amount), new Decimal(0));
    const totalExpenses = expList.reduce((acc, e) => acc.plus(e.amount), new Decimal(0));

    const summary = {
      businessName: business.name,
      currency: currency || "Not set",
      totalInvoiced: formatMoney(totalInvoiced.toFixed(2), currency),
      totalIncome: formatMoney(totalIncome.toFixed(2), currency),
      totalExpenses: formatMoney(totalExpenses.toFixed(2), currency),
      totalOverdue: formatMoney(totalOverdue.toFixed(2), currency),
    };

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiKey) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: `You are a Freelancer Invoicing Assistant. Help draft professional invoice descriptions, payment reminder emails, or summarize verified records below. Never fabricate numbers.\n\nMetrics:\n${JSON.stringify(summary, null, 2)}\n\nRequest: ${input.prompt}`,
                  },
                ],
              },
            ],
          }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return jsonOk({ answer: text, provider: "gemini" });
      }
    }

    const lower = input.prompt.toLowerCase();
    let answer = "";
    if (lower.includes("reminder") || lower.includes("email") || lower.includes("follow")) {
      answer = `Subject: Friendly Payment Reminder from ${business.name}\n\nHi there,\n\nI hope you're doing well! This is a quick reminder regarding your outstanding invoice balance. Please let me know if you need the PDF resent or have any questions.\n\nBest regards,\n${business.ownerName || business.name}`;
    } else if (lower.includes("description") || lower.includes("draft")) {
      answer = `Suggested Invoice Line Item Description:\n"Professional freelance services — design, development, and consultation deliverables completed per agreed project scope."`;
    } else {
      answer = `Financial Summary for ${business.name}:\n• Total Income: ${summary.totalIncome}\n• Total Expenses: ${summary.totalExpenses}\n• Total Invoiced: ${summary.totalInvoiced}\n• Overdue Balance: ${summary.totalOverdue}`;
    }

    return jsonOk({
      answer,
      provider: "built_in_assistant",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
