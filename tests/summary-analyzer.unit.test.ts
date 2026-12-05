import { describe, expect, it } from "vitest";
import { parseSummaryDeterministically } from "@/lib/summary-analyzer";

describe("Summary Analyzer deterministic parser", () => {
  it("extracts multi-client sections, matches existing clients, and computes totals", () => {
    const summary = `Client: Atelier Nord (Nord Studio)
Email: billing@ateliernord.example
Project: Brand Identity
Due: 2026-12-20
- Logo System: 1200
- Landing Build (10 hrs @ 80)
Expense: Font License - 95
Notes: Approved on call.

---

Client: Vespera Labs
Project: Q4 Estimate
- Prototype: 750
Notes: Send as estimate.`;

    const results = parseSummaryDeterministically(
      summary,
      [
        {
          id: "client-1",
          name: "Atelier Nord",
          companyName: "Nord Studio",
          email: "billing@ateliernord.example",
          phone: null,
          currency: "USD",
        },
      ],
      "USD"
    );

    expect(results).toHaveLength(2);

    expect(results[0]!.matchedClientId).toBe("client-1");
    expect(results[0]!.matchStatus).toBe("matched");
    expect(results[0]!.projectTitle).toBe("Brand Identity");
    expect(results[0]!.dueDate).toBe("2026-12-20");
    expect(results[0]!.lineItems).toHaveLength(2);
    expect(results[0]!.estimatedTotal).toBe("2000.00");
    expect(results[0]!.expenses).toHaveLength(1);
    expect(results[0]!.expenses[0]!.amount).toBe("95.00");
    expect(results[0]!.suggestedAction).toBe("create_invoice");

    expect(results[1]!.matchedClientId).toBeNull();
    expect(results[1]!.matchStatus).toBe("new");
    expect(results[1]!.suggestedAction).toBe("create_estimate");
    expect(results[1]!.estimatedTotal).toBe("750.00");
  });
});
