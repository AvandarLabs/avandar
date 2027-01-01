import { expect } from "./data-page-list.fixtures";
import { openDashboards } from "./helpers/dataPagePictureEditorHelpers";
import { parseDataPageIdFromEditorUrl } from "./helpers/parseDataPageIdFromEditorUrl";
import { signInToDataPageWorkspace } from "./helpers/signInToDataPageWorkspace";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import type { ListFixtures } from "./data-page-list.fixtures";
import type { E2EWorkerCredentials } from "./fixtures/e2e.fixture";
import type { Locator, Page } from "@playwright/test";

/** Signs in to the fixture workspace and opens the page list. */
export async function signInToList({
  page,
  fixtures,
  user,
}: Readonly<{
  page: Page;
  fixtures: ListFixtures;
  user: E2EWorkerCredentials;
}>): Promise<void> {
  await signInToDataPageWorkspace({
    page,
    options: { ...user, workspaceSlug: fixtures.workspaceSlug },
  });
  await openDashboards(page);
}

/** Finds a list row by its exact page title. */
export function pageRow({
  page,
  title,
}: Readonly<{ page: Page; title: string }>): Locator {
  return page
    .getByRole("table")
    .getByRole("row")
    .filter({
      has: page.getByRole("link", { name: title, exact: true }),
    });
}

/** Finds the action menu of a page row. */
export function pageMenuTrigger({
  page,
  title,
}: Readonly<{ page: Page; title: string }>): Locator {
  return pageRow({ page, title }).getByRole("button", {
    name: `More for ${title}`,
  });
}

/** Opens the editor from a page link. */
export async function openPageRow({
  page,
  title,
}: Readonly<{ page: Page; title: string }>): Promise<void> {
  await pageRow({ page, title })
    .getByRole("link", { name: title, exact: true })
    .click();
}

/** Selects the report type in the list filter. */
export async function filterToDonorReports(page: Page): Promise<void> {
  await page.getByRole("combobox", { name: "Type", exact: true }).click();
  await page.getByRole("option", { name: /^Donor report \(/ }).click();
}

/** Copies a page from its row menu and opens the copy. */
export async function copyFromList({
  page,
  fixtures,
  title,
}: Readonly<{
  page: Page;
  fixtures: ListFixtures;
  title: string;
}>): Promise<string> {
  await pageMenuTrigger({ page, title }).click();
  const [response] = await Promise.all([
    page.waitForResponse((reply) => {
      return reply.url().endsWith("/rpc/rpc_data_pages__create_copy");
    }),
    page.getByRole("menuitem", { name: "Make a copy" }).click(),
  ]);
  expect(response.ok()).toBe(true);
  const id: unknown = await response.json();
  if (typeof id !== "string") {
    throw new Error("Copy returned no page ID");
  }
  fixtures.pageIds.add(id);
  await expect(page).toHaveURL(
    (url) => {
      return parseDataPageIdFromEditorUrl(url.href) === id;
    },
    { timeout: LONG_WAIT },
  );
  return id;
}

/** Runs an editor interaction in a separate tab. */
export async function openEditorInNewTab({
  page,
  fixtures,
  id,
  run,
}: Readonly<{
  page: Page;
  fixtures: ListFixtures;
  id: string;
  run: (tab: Page) => Promise<void>;
}>): Promise<void> {
  const tab = await page.context().newPage();
  try {
    await tab.goto(`/${fixtures.workspaceSlug}/dashboards/edit/${id}`);
    await expect(tab.getByLabel("Page content")).toBeVisible({
      timeout: LONG_WAIT,
    });
    await run(tab);
  } finally {
    await tab.close();
  }
}

/** Waits for the picture to render from stored bytes. */
export async function expectPicture({
  page,
  alt,
}: Readonly<{ page: Page; alt: string }>): Promise<void> {
  await expect
    .poll(
      async () => {
        return page
          .getByRole("img", { name: alt, exact: true })
          .evaluateAll((images) => {
            return images.map((image) => {
              return (image as HTMLImageElement).naturalWidth;
            });
          });
      },
      { timeout: MEDIUM_WAIT },
    )
    .toEqual([1]);
}

/** Types at the end of a paragraph, even when its text wraps. */
export async function insertAtParagraphEnd({
  paragraph,
  text,
}: Readonly<{ paragraph: Locator; text: string }>): Promise<void> {
  await paragraph.click();
  await paragraph.evaluate((element) => {
    const selection = getSelection();
    const range = document.createRange();
    range.selectNodeContents(element);
    range.collapse(false);
    selection?.removeAllRanges();
    selection?.addRange(range);
  });
  await paragraph.page().keyboard.insertText(text);
}

/** Moves through menu items with ArrowDown until the target receives focus. */
export async function arrowDownTo(item: Locator): Promise<void> {
  await expect(item).toBeVisible();
  await expect(async () => {
    const focused = await item.evaluate((element) => {
      return element === document.activeElement;
    });
    if (!focused) {
      await item.page().keyboard.press("ArrowDown");
    }
    await expect(item).toBeFocused({ timeout: 100 });
  }).toPass({ timeout: 2000, intervals: [100] });
}

/** Waits for the editor to report a saved page. */
export async function expectSaved(page: Page): Promise<void> {
  await expect(
    page.getByRole("paragraph").filter({ hasText: /^Saved$/ }),
  ).toBeVisible({ timeout: MEDIUM_WAIT });
}

/** Changes the page type through the row menu. */
export async function changeType({
  page,
  title,
  type,
}: Readonly<{ page: Page; title: string; type: string }>): Promise<void> {
  await pageMenuTrigger({ page, title }).click();
  await page.getByRole("menuitem", { name: "Change type" }).click();
  await page.getByRole("menuitemradio", { name: type, exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: `Type changed to ${type}` }),
  ).toHaveCount(1);
}
