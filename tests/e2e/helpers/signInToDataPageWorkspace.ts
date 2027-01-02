import { expect } from "../fixtures/e2e.fixture";
import { submitSignInForm } from "./auth";
import { dismissBillingModalIfVisible } from "./dismissBillingModal";
import { LONG_WAIT } from "./timeouts";
import type { Page } from "@playwright/test";

/** Signs in to the draft author's workspace for the saving scenarios. */
export async function signInToDataPageWorkspace({
  page,
  options,
}: Readonly<{
  page: Page;
  options: Readonly<{ email: string; password: string; workspaceSlug: string }>;
}>): Promise<void> {
  const workspacePath = `/${options.workspaceSlug}`;
  await page.goto(`/signin?redirect=${encodeURIComponent(workspacePath)}`, {
    waitUntil: "domcontentloaded",
  });
  await submitSignInForm(page, options);
  await expect(page).toHaveURL(
    (url) => {
      return url.pathname === workspacePath;
    },
    {
      timeout: LONG_WAIT,
    },
  );
  await dismissBillingModalIfVisible(page);
}
