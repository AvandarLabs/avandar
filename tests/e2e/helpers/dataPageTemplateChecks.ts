import { expect } from "@playwright/test";
import { parseDataPageIdFromEditorUrl } from "./parseDataPageIdFromEditorUrl";
import { LONG_WAIT } from "./timeouts";
import type { Locator, Page } from "@playwright/test";

/** Waits for the editor to confirm that its draft is saved. */
export async function saved(page: Page): Promise<void> {
  await expect(
    page.getByRole("paragraph").filter({ hasText: /^Saved$/ }),
  ).toBeVisible({ timeout: LONG_WAIT });
}

/** Opens a blank page and records its ID for cleanup. */
export async function createPage({
  page,
  ids,
}: {
  page: Page;
  ids: string[];
}): Promise<string> {
  await page.getByRole("link", { name: "Dashboards" }).click();
  await page
    .getByRole("button", { name: "Create a dashboard" })
    .first()
    .click();
  await expect(page.getByLabel("Page title")).toBeVisible({
    timeout: LONG_WAIT,
  });
  const id = parseDataPageIdFromEditorUrl(page.url());
  if (!id) {
    throw new Error("No page id in editor URL");
  }
  ids.push(id);
  return id;
}

/** Traverses keyboard focus until the target is reached. */
export async function tabTo({
  page,
  target,
  tab,
}: {
  page: Page;
  target: Locator;
  tab: string;
}): Promise<void> {
  for (
    let i = 0;
    i < 40 &&
    !(await target.evaluate((element) => {
      return element === document.activeElement;
    }));
    i++
  ) {
    await page.keyboard.press(tab);
  }
  await expect(target).toBeFocused();
}
