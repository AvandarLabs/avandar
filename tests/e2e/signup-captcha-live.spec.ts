import { expect, test } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import { cleanupTestUser } from "./helpers/cleanupTestUser";
import { createE2ESupabaseAnonClient } from "./helpers/supabase";
import { LONG_WAIT } from "./helpers/timeouts";
import {
  E2E_THIRD_PARTY_TAG,
  E2eThirdPartyMode,
} from "./setup/E2eThirdPartyMode/E2eThirdPartyMode";
import { TURNSTILE_URL_PATTERN } from "./setup/stubTurnstileScript";

/**
 * Runs against a local stack that has captcha ENABLED with Cloudflare's test
 * secret, and against the real Cloudflare script. See "Verifying captcha
 * locally" in `docs/signup-protection.md` for how to prepare that stack.
 *
 * `E2E_CAPTCHA_ENABLED_STACK` states that the stack was prepared. On an
 * ordinary stack these tests would fail for the wrong reason, so a default
 * run skips them and a third-party run without the variable fails loudly.
 */
test.describe("captcha enforcement on a captcha-enabled stack", () => {
  test.beforeEach(async ({ context }) => {
    E2eThirdPartyMode.requireEnv({
      test,
      variableNames: ["E2E_CAPTCHA_ENABLED_STACK"],
    });
    await context.unroute(TURNSTILE_URL_PATTERN);
  });

  test(
    "rejects a sign-up request that carries no captcha token",
    { tag: E2E_THIRD_PARTY_TAG },
    async () => {
      const email = `e2e-no-token-${Date.now()}@avandarlabs.com`;

      try {
        // Sent straight to the Auth API on purpose. The form always sends a
        // token, and a request without one is exactly what a script does.
        const { error } = await createE2ESupabaseAnonClient().auth.signUp({
          email,
          password: `E2E-no-token-pass-${Date.now()}!`,
        });

        expect(error?.code).toBe("captcha_failed");
      } finally {
        await cleanupTestUser(email);
      }
    },
  );

  test(
    "registers an ordinary address through the form with a real token",
    { tag: E2E_THIRD_PARTY_TAG },
    async ({ page }) => {
      const uniqueSuffix = Date.now();
      const email = `e2e-captcha-live-${uniqueSuffix}@avandarlabs.com`;
      const password = `E2E-captcha-live-pass-${uniqueSuffix}!`;

      try {
        await page.goto("/register");
        await page.getByLabel("Email").fill(email);
        await page.locator('input[name="password"]').fill(password);
        await page.locator('input[name="confirmPassword"]').fill(password);
        await page.getByRole("button", { name: "Register" }).click();

        await expect(page).not.toHaveURL(/\/register/, { timeout: LONG_WAIT });
      } finally {
        await cleanupTestUser(email);
      }
    },
  );

  test(
    "signs in through the form with a real token",
    { tag: E2E_THIRD_PARTY_TAG },
    async ({ page, e2eWorkerDb }) => {
      await signInWithEmailPassword(page, {
        email: e2eWorkerDb.primaryUser.email,
        password: e2eWorkerDb.primaryUser.password,
        workspaceSlug: e2eWorkerDb.workspaceSlug,
      });
    },
  );
});
