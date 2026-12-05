import Decimal from "decimal.js";
import { z } from "zod";

export interface ExistingClientRef {
  id: string;
  name: string;
  companyName: string | null;
  email: string | null;
  phone: string | null;
  currency: string | null;
}

export interface AnalyzedLineItem {
  description: string;
  quantity: string;
  unitPrice: string;
  taxRate: string;
}

export interface AnalyzedExpenseItem {
  description: string;
  amount: string;
  category: string;
}

export type ClientSuggestedAction =
  | "create_invoice"
  | "create_estimate"
  | "create_project"
  | "save_client_only";

export interface AnalyzedClientBlock {
  clientName: string;
  companyName: string | null;
  email: string | null;
  phone: string | null;
  matchedClientId: string | null;
  matchStatus: "matched" | "new";
  currency: string;
  projectTitle: string | null;
  dueDate: string | null;
  notes: string;
  lineItems: AnalyzedLineItem[];
  expenses: AnalyzedExpenseItem[];
  suggestedAction: ClientSuggestedAction;
  estimatedTotal: string;
}

const aiResponseSchema = z.object({
  clients: z.array(
    z.object({
      clientName: z.string().min(1),
      companyName: z.string().nullable().optional(),
      email: z.string().nullable().optional(),
      phone: z.string().nullable().optional(),
      currency: z.string().optional(),
      projectTitle: z.string().nullable().optional(),
      dueDate: z.string().nullable().optional(),
      notes: z.string().optional(),
      suggestedAction: z
        .enum(["create_invoice", "create_estimate", "create_project", "save_client_only"])
        .optional(),
      lineItems: z
        .array(
          z.object({
            description: z.string().min(1),
            quantity: z.union([z.number(), z.string()]).optional(),
            unitPrice: z.union([z.number(), z.string()]),
            taxRate: z.union([z.number(), z.string()]).optional(),
          })
        )
        .optional(),
      expenses: z
        .array(
          z.object({
            description: z.string().min(1),
            amount: z.union([z.number(), z.string()]),
            category: z.string().optional(),
          })
        )
        .optional(),
    })
  ),
});

function matchExistingClient(
  candidate: { clientName: string; companyName?: string | null; email?: string | null },
  existingClients: ExistingClientRef[]
): ExistingClientRef | null {
  const emailNorm = candidate.email?.trim().toLowerCase();
  const nameNorm = candidate.clientName.trim().toLowerCase();
  const companyNorm = candidate.companyName?.trim().toLowerCase();

  if (emailNorm) {
    const byEmail = existingClients.find((c) => c.email?.trim().toLowerCase() === emailNorm);
    if (byEmail) return byEmail;
  }

  const byExact = existingClients.find((c) => {
    const cName = c.name.trim().toLowerCase();
    const cComp = c.companyName?.trim().toLowerCase();
    return (
      cName === nameNorm ||
      (cComp && cComp === nameNorm) ||
      (companyNorm && (cComp === companyNorm || cName === companyNorm))
    );
  });
  if (byExact) return byExact;

  const byPartial = existingClients.find((c) => {
    const cName = c.name.trim().toLowerCase();
    const cComp = c.companyName?.trim().toLowerCase() || "";
    return (
      (nameNorm.length >= 3 && (cName.includes(nameNorm) || cComp.includes(nameNorm))) ||
      (cName.length >= 3 && nameNorm.includes(cName))
    );
  });
  return byPartial || null;
}

function computeEstimatedTotal(items: AnalyzedLineItem[]): string {
  return items
    .reduce((acc, item) => {
      const qty = new Decimal(item.quantity || "1");
      const price = new Decimal(item.unitPrice || "0");
      return acc.plus(qty.times(price));
    }, new Decimal(0))
    .toFixed(2);
}

function detectCurrency(text: string, fallback: string): string {
  const upper = text.toUpperCase();
  for (const code of ["INR", "USD", "EUR", "GBP", "AED", "SGD", "CAD", "AUD"]) {
    if (new RegExp(`\\b${code}\\b`).test(upper)) return code;
  }
  if (text.includes("₹")) return "INR";
  if (text.includes("€")) return "EUR";
  if (text.includes("£")) return "GBP";
  if (text.includes("$")) return "USD";
  return fallback || "USD";
}

function parseAmount(raw: string): string | null {
  const cleaned = raw.replace(/[,$\s₹€£]/g, "");
  if (!/^\d+(\.\d{1,4})?$/.test(cleaned)) return null;
  return new Decimal(cleaned).toFixed(2);
}

function parseLineItem(line: string): AnalyzedLineItem | null {
  // Match patterns like:
  // "- UI Design (10 hrs @ $80/hr)" or "Frontend Dev: 2 x 500" or "Brand Kit - $1,500"
  const clean = line.replace(/^[-*•\d.)\s]+/, "").trim();
  if (!clean) return null;

  // Pattern 1: "Description (qty hrs/units @ price)"
  const qtyAtMatch = clean.match(
    /^(.+?)\s*\(?\s*(\d+(?:\.\d+)?)\s*(?:hrs?|hours?|days?|units?|x)?\s*@\s*[₹$€£]?\s*([\d,]+(?:\.\d+)?)(?:\/\w+)?\s*\)?$/i
  );
  if (qtyAtMatch) {
    const desc = qtyAtMatch[1]!.replace(/[:\-–—]+$/, "").trim();
    const qty = qtyAtMatch[2]!;
    const unitPrice = parseAmount(qtyAtMatch[3]!);
    if (desc && unitPrice) {
      return { description: desc, quantity: qty, unitPrice, taxRate: "0" };
    }
  }

  // Pattern 2: "Description - $1,200" or "Description: INR 25000"
  const simpleMatch = clean.match(
    /^(.+?)\s*(?::|-|–|—)\s*(?:USD|INR|EUR|GBP|AED|SGD|CAD|AUD)?\s*[₹$€£]?\s*([\d,]+(?:\.\d+)?)\s*(?:USD|INR|EUR|GBP)?$/i
  );
  if (simpleMatch) {
    const desc = simpleMatch[1]!.trim();
    const unitPrice = parseAmount(simpleMatch[2]!);
    if (desc && unitPrice && !/^(phone|tel|due|date|tax)/i.test(desc)) {
      return { description: desc, quantity: "1", unitPrice, taxRate: "0" };
    }
  }

  return null;
}

export function parseSummaryDeterministically(
  summaryText: string,
  existingClients: ExistingClientRef[],
  defaultCurrency: string
): AnalyzedClientBlock[] {
  // Split into sections by "---", double-blank+Client:, or explicit "Client:" headings
  const normalized = summaryText.replace(/\r\n/g, "\n").trim();
  let rawBlocks: string[] = [];

  if (/^-{3,}$/m.test(normalized)) {
    rawBlocks = normalized.split(/^-{3,}$/m).map((b) => b.trim()).filter(Boolean);
  } else if ((normalized.match(/(?:^|\n)\s*(?:client|customer|account)\s*:/gi) || []).length > 1) {
    rawBlocks = normalized
      .split(/(?=(?:^|\n)\s*(?:client|customer|account)\s*:)/gi)
      .map((b) => b.trim())
      .filter(Boolean);
  } else {
    rawBlocks = [normalized];
  }

  const results: AnalyzedClientBlock[] = [];

  for (const block of rawBlocks) {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;

    let clientName = "";
    let companyName: string | null = null;
    let email: string | null = null;
    let phone: string | null = null;
    let projectTitle: string | null = null;
    let dueDate: string | null = null;
    const lineItems: AnalyzedLineItem[] = [];
    const expenses: AnalyzedExpenseItem[] = [];
    const noteLines: string[] = [];

    const currency = detectCurrency(block, defaultCurrency);

    // Extract email anywhere in block
    const emailMatch = block.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    if (emailMatch) email = emailMatch[0];

    for (const line of lines) {
      const clientHdr = line.match(/^(?:client|customer|account)\s*:\s*(.+)$/i);
      if (clientHdr) {
        const val = clientHdr[1]!.trim();
        // Handle "Jane Doe (Acme Corp)" or "Acme Corp - Jane Doe"
        const paren = val.match(/^(.+?)\s*\(([^)]+)\)$/);
        if (paren) {
          clientName = paren[1]!.trim();
          companyName = paren[2]!.trim();
        } else {
          clientName = val;
        }
        continue;
      }

      const compHdr = line.match(/^(?:company|organization|studio|business)\s*:\s*(.+)$/i);
      if (compHdr) {
        companyName = compHdr[1]!.trim();
        continue;
      }

      const phoneHdr = line.match(/^(?:phone|mobile|tel)\s*:\s*(.+)$/i);
      if (phoneHdr) {
        phone = phoneHdr[1]!.trim();
        continue;
      }

      const emailHdr = line.match(/^(?:email|mail)\s*:\s*(.+)$/i);
      if (emailHdr) {
        const m = emailHdr[1]!.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
        if (m) email = m[0];
        continue;
      }

      const projHdr = line.match(/^(?:project|engagement|scope|title)\s*:\s*(.+)$/i);
      if (projHdr) {
        projectTitle = projHdr[1]!.trim();
        continue;
      }

      const dueHdr = line.match(/^(?:due|due date|deadline)\s*:\s*(\d{4}-\d{2}-\d{2})/i);
      if (dueHdr) {
        dueDate = dueHdr[1]!;
        continue;
      }

      const expHdr = line.match(
        /^(?:[-*•]\s*)?(?:expense|cost|reimbursement|software|hosting|domain)\s*[:\-–]\s*(.+?)\s*(?::|-|–)\s*[₹$€£]?\s*([\d,]+(?:\.\d+)?)$/i
      );
      if (expHdr) {
        const amt = parseAmount(expHdr[2]!);
        if (amt) {
          expenses.push({
            description: expHdr[1]!.trim(),
            amount: amt,
            category: "Project Expense",
          });
          continue;
        }
      }

      const item = parseLineItem(line);
      if (item) {
        lineItems.push(item);
        continue;
      }

      noteLines.push(line);
    }

    // If no explicit "Client:" header was used, try matching existing client or using first line
    if (!clientName) {
      const matchedInText = existingClients.find((c) => {
        const n = c.name.toLowerCase();
        const co = c.companyName?.toLowerCase() || "";
        const lowerBlock = block.toLowerCase();
        return (n.length >= 3 && lowerBlock.includes(n)) || (co.length >= 3 && lowerBlock.includes(co));
      });
      if (matchedInText) {
        clientName = matchedInText.name;
        companyName = companyName || matchedInText.companyName;
      } else {
        const firstClean = (noteLines[0] || lines[0] || "New Client").replace(/^[-*•#\s]+/, "").slice(0, 60);
        clientName = firstClean;
      }
    }

    const matched = matchExistingClient({ clientName, companyName, email }, existingClients);
    const isEstimate = /\b(estimate|quote|quotation|proposal)\b/i.test(block);
    const suggestedAction: ClientSuggestedAction =
      lineItems.length > 0
        ? isEstimate
          ? "create_estimate"
          : "create_invoice"
        : projectTitle
          ? "create_project"
          : "save_client_only";

    results.push({
      clientName: matched?.name || clientName,
      companyName: companyName ?? matched?.companyName ?? null,
      email: email ?? matched?.email ?? null,
      phone: phone ?? matched?.phone ?? null,
      matchedClientId: matched?.id ?? null,
      matchStatus: matched ? "matched" : "new",
      currency: matched?.currency || currency,
      projectTitle,
      dueDate,
      notes: noteLines.join("\n").trim(),
      lineItems,
      expenses,
      suggestedAction,
      estimatedTotal: computeEstimatedTotal(lineItems),
    });
  }

  return results;
}

export async function analyzeSummaryText(params: {
  summaryText: string;
  existingClients: ExistingClientRef[];
  defaultCurrency: string;
}): Promise<{ provider: "gemini" | "built_in_analyzer"; clients: AnalyzedClientBlock[] }> {
  const { summaryText, existingClients, defaultCurrency } = params;
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  if (geminiKey) {
    try {
      const clientHints = existingClients.slice(0, 40).map((c) => ({
        name: c.name,
        companyName: c.companyName,
        email: c.email,
      }));
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            generationConfig: {
              responseMimeType: "application/json",
            },
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: `Extract structured per-client billing, project, line items, and expense data from the user's summary.
Return ONLY valid JSON matching:
{
  "clients": [
    {
      "clientName": "string",
      "companyName": "string or null",
      "email": "string or null",
      "phone": "string or null",
      "currency": "3-letter code like ${defaultCurrency}",
      "projectTitle": "string or null",
      "dueDate": "YYYY-MM-DD or null",
      "notes": "string",
      "suggestedAction": "create_invoice | create_estimate | create_project | save_client_only",
      "lineItems": [{ "description": "string", "quantity": "1", "unitPrice": "0.00", "taxRate": "0" }],
      "expenses": [{ "description": "string", "amount": "0.00", "category": "string" }]
    }
  ]
}
Never invent amounts or clients not present in the summary.
Existing clients for matching hints: ${JSON.stringify(clientHints)}

Summary:
${summaryText}`,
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
        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawText) {
          const parsed = aiResponseSchema.parse(JSON.parse(rawText));
          if (parsed.clients.length > 0) {
            const mapped: AnalyzedClientBlock[] = parsed.clients.map((c) => {
              const matched = matchExistingClient(
                { clientName: c.clientName, companyName: c.companyName, email: c.email },
                existingClients
              );
              const items: AnalyzedLineItem[] = (c.lineItems || []).map((li) => ({
                description: li.description,
                quantity: String(li.quantity ?? "1"),
                unitPrice: new Decimal(String(li.unitPrice || "0")).toFixed(2),
                taxRate: String(li.taxRate ?? "0"),
              }));
              const exps: AnalyzedExpenseItem[] = (c.expenses || []).map((ex) => ({
                description: ex.description,
                amount: new Decimal(String(ex.amount || "0")).toFixed(2),
                category: ex.category || "Project Expense",
              }));
              const action: ClientSuggestedAction =
                c.suggestedAction ||
                (items.length > 0 ? "create_invoice" : c.projectTitle ? "create_project" : "save_client_only");
              return {
                clientName: matched?.name || c.clientName,
                companyName: c.companyName ?? matched?.companyName ?? null,
                email: c.email ?? matched?.email ?? null,
                phone: c.phone ?? matched?.phone ?? null,
                matchedClientId: matched?.id ?? null,
                matchStatus: matched ? "matched" : "new",
                currency: (c.currency || matched?.currency || defaultCurrency || "USD").toUpperCase(),
                projectTitle: c.projectTitle ?? null,
                dueDate: c.dueDate ?? null,
                notes: c.notes || "",
                lineItems: items,
                expenses: exps,
                suggestedAction: action,
                estimatedTotal: computeEstimatedTotal(items),
              };
            });
            return { provider: "gemini", clients: mapped };
          }
        }
      }
    } catch {
      // Fall back to deterministic parser below
    }
  }

  return {
    provider: "built_in_analyzer",
    clients: parseSummaryDeterministically(summaryText, existingClients, defaultCurrency),
  };
}
