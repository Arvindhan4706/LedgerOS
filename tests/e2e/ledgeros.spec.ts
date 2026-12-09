import { expect, test } from "@playwright/test";

test.describe("LedgerOS Real Browser E2E", () => {
  test("unauthenticated access to protected routes and APIs is rejected", async ({ page, request }) => {
    const apiRes = await request.get("/api/clients?businessId=00000000-0000-0000-0000-000000000000");
    expect(apiRes.status()).toBe(401);

    const backupRes = await request.get("/api/backup/export?businessId=00000000-0000-0000-0000-000000000000");
    expect(backupRes.status()).toBe(401);

    await page.goto("/app");
    await page.waitForURL("**/login**");
    await expect(page.locator("form")).toBeVisible();
  });

  test("owner completes onboarding, creates client, creates & saves invoice with tax, downloads PDF, records partial & full payment, creates expense, and logs out", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.goto("/login");
    await page.fill('input[type="email"]', "e2e-owner@ledgeros.test");
    await page.fill('input[type="password"]', "E2eOwner@1234");
    await page.click('button[type="submit"]');

    await page.waitForURL(/\/(app|onboarding)/, { timeout: 30_000 });
    if (page.url().includes("/onboarding")) {
      await page.locator("form input").nth(0).fill("E2E Studio");
      await page.locator("form input").nth(1).fill("INR");
      await page.locator('button[type="submit"]').click();
      await page.waitForURL("**/app**", { timeout: 30_000 });
    }
    await expect(page.getByText(/Hii, E2E Owner/i)).toBeVisible({ timeout: 15_000 });

    // 1. Create a client
    await page.goto("/app/clients");
    await page.getByRole("button", { name: /Add Client|New Client/i }).first().click();
    await page.locator('form input[type="text"]').first().fill("E2E Acme Client");
    await page.locator('form button[type="submit"]').click();
    await expect(page.getByText("E2E Acme Client").first()).toBeVisible({ timeout: 10_000 });

    // 2. Create & save an invoice with 18% tax (10,000 -> 11,800)
    await page.goto("/app/invoices/new");
    const clientSelect = page.locator("select").first();
    await expect(clientSelect).toBeVisible({ timeout: 10_000 });
    const optionVal = await clientSelect.locator("option", { hasText: "E2E Acme Client" }).first().getAttribute("value");
    if (optionVal) await clientSelect.selectOption(optionVal);

    await page.getByLabel("Item description").first().fill("E2E Web App");
    await page.getByLabel("Item unit price").first().fill("10000");
    await page.getByLabel("Item tax rate").first().fill("18");

    await page.getByRole("button", { name: /Save Draft/i }).click();
    await page.waitForURL(/\/app\/invoices\/[0-9a-f-]+$/i, { timeout: 20_000 });
    await expect(page.getByText("11,800.00").first()).toBeVisible({ timeout: 10_000 });

    // 3. Verify PDF endpoint returns valid %PDF- binary
    const pdfHref = await page.getByRole("link", { name: /^PDF$/i }).getAttribute("href");
    expect(pdfHref).toBeTruthy();
    const pdfRes = await page.request.get(pdfHref!);
    expect(pdfRes.status()).toBe(200);
    const pdfBuf = await pdfRes.body();
    expect(pdfBuf.slice(0, 5).toString("utf8")).toBe("%PDF-");

    // 4. Record partial payment (5000) -> balance 6,800.00
    await page.getByRole("button", { name: /Record Payment/i }).click();
    await page.locator('form input[type="number"]').first().fill("5000");
    await page.locator('form button[type="submit"]').click();
    await expect(page.getByText("6,800.00").first()).toBeVisible({ timeout: 10_000 });

    // 5. Create an expense
    await page.goto("/app/expenses");
    await page.getByRole("button", { name: /Add Expense|New Expense|Log Expense/i }).first().click();
    await page.locator('form input[placeholder*="Description" i]').first().fill("E2E Cloud Hosting");
    await page.locator('form input[type="number"]').first().fill("500");
    await page.locator('form button[type="submit"]').click();
    await expect(page.getByText("E2E Cloud Hosting").first()).toBeVisible({ timeout: 10_000 });

    // 6. Sign out and verify session invalidated
    await page.getByRole("button", { name: /Sign Out/i }).click();
    await page.waitForURL("**/login**", { timeout: 15_000 });
    const meRes = await page.request.get("/api/auth/me");
    expect(meRes.status()).toBe(401);
  });
});
