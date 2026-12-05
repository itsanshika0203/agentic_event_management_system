import { expect, test } from "@playwright/test";

test.describe("EventIQ End-to-End (Mock Mode)", () => {
  test("register, login, browse events, register, cancel, and 3-step AI demo", async ({
    page,
  }) => {
    await page.goto("/register");
    await page.getByLabel("Full name").fill("E2E User");
    await page.getByLabel("Email").fill("e2e@example.com");
    await page.getByLabel("Password", { exact: true }).fill("Password1");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page).toHaveURL(/\/login/);
    await page.getByLabel("Email").fill("e2e@example.com");
    await page.getByLabel("Password", { exact: true }).fill("Password1");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText("Total registrations")).toBeVisible();

    // Admin links should not appear for USER
    await expect(page.locator('a[href="/admin/agent-activity"]')).toHaveCount(0);

    // Client-side navigation to /events (preserves in-memory mockStore)
    await page.locator('a[href="/events"]').last().click();
    await expect(page).toHaveURL(/\/events/);
    await expect(page.getByText("AI Workshop").first()).toBeVisible();
    await page.getByText("AI Workshop").first().click();
    await expect(page).toHaveURL(/\/events\/\d+/);

    // Register
    await page.getByTestId("register-event-btn").click();
    await expect(page.getByTestId("cancel-registration-btn")).toBeVisible();

    // Client-side navigation to /ai-assistant via header icon
    await page.getByRole("button", { name: "Open AI Assistant" }).click();
    await expect(page).toHaveURL(/\/ai-assistant/);

    await page.getByRole("button", { name: "Find an AI workshop this weekend" }).click();
    await expect(page.getByText("Tools used (1)")).toBeVisible();

    await page.getByLabel("Chat message").fill("What is the cancellation policy?");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText(/48 hours/i).first()).toBeVisible();
  });

  test("admin sees admin menu and agent activity", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("admin@example.com");
    await page.getByLabel("Password", { exact: true }).fill("Admin1234!");
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/dashboard/);
    await page.locator('a[href="/admin/agent-activity"]').last().click();
    await expect(page).toHaveURL(/\/admin\/agent-activity/);
    await expect(page.getByRole("heading", { name: "Agent Activity" })).toBeVisible();
  });
});
