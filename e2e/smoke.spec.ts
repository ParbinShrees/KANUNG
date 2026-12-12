import { expect, test, type Page } from "@playwright/test";
import { SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD } from "./constants";

// One test, run in order against a server seeded once: each step needs the passwords
// the previous step set, so there are no retries (playwright.config.ts).

const ADMIN_NEW_PASSWORD = "Copper-Kettle-Morning-81";
const CASHIER = { name: "Asha Cashier", email: "asha.cashier@kanung.test", password: "Paper-Lantern-River-27" };
const CASHIER_NEW_PASSWORD = "Silver-Orchard-Window-64";

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function changePassword(page: Page, current: string, next: string) {
  await page.getByLabel("Current password").fill(current);
  await page.getByLabel("New password", { exact: true }).fill(next);
  await page.getByLabel("Confirm new password").fill(next);
  await page.getByRole("button", { name: "Change password" }).click();
}

async function signOut(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
}

test("staff sign-in, forced password change, staff admin and role menus", async ({ page }) => {
  const menu = page.getByRole("navigation", { name: "Back office" });

  await test.step("1. seed admin must change a too-common password first", async () => {
    await signIn(page, SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD);
    await expect(page).toHaveURL(/\/admin\/password$/);
    await expect(page.getByText("Choose a new password before you continue.")).toBeVisible();

    await changePassword(page, SEED_ADMIN_PASSWORD, "password123");
    await expect(page.getByText("This password is too common. Choose another.")).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/password$/);

    await changePassword(page, SEED_ADMIN_PASSWORD, ADMIN_NEW_PASSWORD);
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByText("Your password was changed.")).toBeVisible();
  });

  await test.step("2. admin adds a cashier, who must change their password", async () => {
    await menu.getByRole("link", { name: "Staff" }).click();
    await expect(page).toHaveURL(/\/admin\/staff$/);
    await expect(page.getByRole("table")).toBeVisible();

    const form = page.getByRole("region", { name: "Add staff" });
    await form.getByLabel("Name").fill(CASHIER.name);
    await form.getByLabel("Email").fill(CASHIER.email);
    await form.getByLabel("Password").fill(CASHIER.password);
    await form.getByLabel("Role").selectOption("CASHIER");
    await form.getByRole("button", { name: "Add staff" }).click();
    await expect(form.getByText(`${CASHIER.name} was added.`)).toBeVisible();

    const row = page.getByRole("row").filter({ hasText: CASHIER.email });
    await expect(row.getByText("Must change password")).toBeVisible();
  });

  await test.step("3. admin signs out", async () => {
    await signOut(page);
  });

  await test.step("4. cashier signs in and must change their password", async () => {
    await signIn(page, CASHIER.email, CASHIER.password);
    await expect(page).toHaveURL(/\/admin\/password$/);
    await changePassword(page, CASHIER.password, CASHIER_NEW_PASSWORD);
    await expect(page).toHaveURL(/\/admin$/);
  });

  await test.step("5. cashier sees only POS and Payments, and no Staff page", async () => {
    await expect(menu.getByRole("link")).toHaveText(["POS", "Payments"]);
    await page.goto("/admin/staff");
    await expect(page.getByRole("heading", { name: "You do not have access" })).toBeVisible();
  });

  await test.step("6. after sign-out, /admin goes to the login page", async () => {
    await signOut(page);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login$/);
    await expect(page.getByRole("heading", { name: "Staff sign in" })).toBeVisible();
  });
});
