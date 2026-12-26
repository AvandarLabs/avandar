import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { expect, test } from "./fixtures/e2e.fixture";
import { openDevDataPage } from "./helpers/devDataPage";

test("up from a second list item stays in the editor", async ({
  page,
  e2eWorkerDb,
}) => {
  await openDevDataPage(page, { e2eWorkerDb });
  await page.getByLabel("Page title").press("Enter");
  await page.keyboard.type("- first");
  await page.keyboard.press("Enter");
  await page.keyboard.type("second");
  await page.keyboard.press("ArrowUp");
  await expect(page.getByLabel("Page title")).not.toBeFocused();
});

test("IME confirmation does not leave the title", async ({
  page,
  e2eWorkerDb,
}) => {
  await openDevDataPage(page, { e2eWorkerDb });
  const title = page.getByLabel("Page title");
  await title.focus();
  await title.evaluate((element) => {
    element.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        keyCode: 229,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await expect(title).toBeFocused();
});

test("an empty page starts with a blank paragraph and saves a valid titled page", async ({
  page,
  e2eWorkerDb,
}) => {
  const devPage = await openDevDataPage(page, { e2eWorkerDb, blocks: [] });
  const title = page.getByLabel("Page title");
  const paragraphs = page.getByLabel("Page content").locator("> p");
  await expect(title).toBeFocused();
  await expect(paragraphs).toHaveCount(1);
  await expect(paragraphs).toHaveText("");
  await page.keyboard.type("Fresh page");
  const stored = await devPage.read();
  expect(DataPageDocument.fromJson(stored).status).toBe("ready");
  expect(stored.header.title).toBe("Fresh page");
  expect(stored.blocks).toMatchObject([{ type: "paragraph", content: [] }]);
});
