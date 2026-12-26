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

test("an empty page reads as a valid document", async ({
  page,
  e2eWorkerDb,
}) => {
  const devPage = await openDevDataPage(page, { e2eWorkerDb, blocks: [] });
  const document = await devPage.read();
  expect(document.blocks).toHaveLength(1);
  await expect(page.locator("main")).toHaveCount(1);
});
