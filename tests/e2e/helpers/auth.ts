import { expect } from "@playwright/test";
import { SEEDED_WORKSPACE_MENU_BUTTON_NAME } from "./constants";
import { dismissBillingModalIfVisible } from "./dismissBillingModal";
import { LONG_WAIT } from "./timeouts";
import type { Page } from "@playwright/test";

type SignInOptions = {
  email: string;
  password: string;
  /** Workspace slug to open after sign-in. */
  workspaceSlug: string;
};

/**
 * Opens `/register`, fills the form with one address and password, and submits
 * it. It does not wait for the outcome, so each spec asserts its own.
 */
export async function submitRegistrationForm(
  page: Page,
  options: Readonly<{ email: string; password: string }>,
): Promise<void> {
  await page.goto("/register");
  await page.getByLabel("Email").fill(options.email);
  await page.locator('input[name="password"]').fill(options.password);
  await page.locator('input[name="confirmPassword"]').fill(options.password);
  await page.getByRole("button", { name: "Register" }).click();
}

/** Submits the sign-in form on the current page. */
export async function submitSignInForm(
  page: Page,
  options: Readonly<Pick<SignInOptions, "email" | "password">>,
): Promise<void> {
  await page.getByLabel("Email").fill(options.email);
  await page.getByRole("textbox", { name: "Password" }).fill(options.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/**
 * Signs in via `/signin`, waits until the route leaves the sign-in page, then
 * navigates to the given workspace home.
 */
export async function signInWithEmailPassword(
  page: Page,
  options: SignInOptions,
): Promise<void> {
  await page.goto("/signin", { waitUntil: "domcontentloaded" });
  await submitSignInForm(page, options);
  await expect(page).not.toHaveURL(/\/signin/, { timeout: LONG_WAIT });

  await page.goto(`/${options.workspaceSlug}`, {
    waitUntil: "domcontentloaded",
  });

  await expect(page).toHaveURL(new RegExp(`/${options.workspaceSlug}`), {
    timeout: LONG_WAIT,
  });

  await dismissBillingModalIfVisible(page);
}

/**
 * Signs out through the workspace user menu and resolves on the sign-in page.
 * Use it, for example, when an E2E test needs to end a workspace session.
 */
export async function signOutViaUserMenu(page: Page): Promise<void> {
  await page
    .getByRole("button", { name: SEEDED_WORKSPACE_MENU_BUTTON_NAME })
    .click();
  await page.getByRole("menuitem", { name: "Sign Out" }).click();
  await expect(page).toHaveURL(/\/signin/, { timeout: LONG_WAIT });
}

/**
 * Changes the signed-in account and opens the requested workspace.
 * Use it, for example, to test access to shared content as another user.
 */
export async function switchToWorkspaceUser(
  page: Page,
  options: SignInOptions,
): Promise<void> {
  await signOutViaUserMenu(page);
  await signInWithEmailPassword(page, options);
}
