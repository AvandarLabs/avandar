import { expect, test } from "./fixtures/e2e.fixture";
import { cleanupTestUser } from "./helpers/cleanupTestUser";
import { createSupabaseAdminClient } from "./helpers/supabaseAdminClient";
import { LONG_WAIT } from "./helpers/timeouts";

function _isSelfRegistrationDisabled(): boolean {
  const raw = process.env.VITE_FEATURE_FLAGS ?? "";
  return raw
    .split(",")
    .map((flag) => {
      return flag.trim();
    })
    .includes("disable-self-registration");
}

test.describe("account registration", () => {
  test("creates a new account", async ({ page }) => {
    test.skip(
      _isSelfRegistrationDisabled(),
      "Self-registration is disabled (VITE_FEATURE_FLAGS includes disable-self-registration).",
    );

    const uniqueSuffix = Date.now();
    const email = `e2e-register-${uniqueSuffix}@avandarlabs.com`;
    const password = `E2E-register-pass-${uniqueSuffix}!`;

    try {
      await page.goto("/register");

      await page.getByLabel("Email").fill(email);
      await page.locator('input[name="password"]').fill(password);
      await page.locator('input[name="confirmPassword"]').fill(password);
      await page.getByRole("button", { name: "Register" }).click();

      await expect(page).not.toHaveURL(/\/register/, { timeout: LONG_WAIT });

      await expect(
        page.getByRole("heading", {
          name: /welcome to your first workspace/i,
        }),
      ).toBeVisible({ timeout: LONG_WAIT });
    } finally {
      await cleanupTestUser(email);
    }
  });

  test("rejects a disposable-domain address without creating a user", async ({
    page,
  }) => {
    test.skip(
      _isSelfRegistrationDisabled(),
      "Self-registration is disabled (VITE_FEATURE_FLAGS includes disable-self-registration).",
    );

    const uniqueSuffix = Date.now();
    // mailinator.com is on the upstream disposable list, which the
    // migrations load into the local database.
    const email = `e2e-disposable-${uniqueSuffix}@mailinator.com`;
    const password = `E2E-register-pass-${uniqueSuffix}!`;

    try {
      await page.goto("/register");

      await page.getByLabel("Email").fill(email);
      await page.locator('input[name="password"]').fill(password);
      await page.locator('input[name="confirmPassword"]').fill(password);
      await page.getByRole("button", { name: "Register" }).click();

      await expect(
        page.getByText(
          "Please use a permanent email address. Temporary email services are not supported.",
        ),
      ).toBeVisible({ timeout: LONG_WAIT });

      // The sentence is the email field's own error, so focus moves to that
      // field and a screen reader announces it.
      await expect(page.getByLabel("Email")).toBeFocused();
      await expect(page.getByLabel("Email")).toHaveAttribute(
        "aria-invalid",
        "true",
      );

      // The database is read only as an oracle: the rejection must have
      // happened before any user row was written.
      const { data: userId, error: lookupError } =
        await createSupabaseAdminClient().rpc("util__get_user_id_by_email", {
          p_email: email,
        });
      expect(lookupError, "the user lookup itself must succeed").toBeNull();
      const hasUser = typeof userId === "string" && userId !== "";
      expect(hasUser, "a user row was written for a disposable address").toBe(
        false,
      );
    } finally {
      await cleanupTestUser(email);
    }
  });
});
