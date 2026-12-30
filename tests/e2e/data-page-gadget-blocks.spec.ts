import { expect, test } from "./fixtures/e2e.fixture";
import { openDevDataPage } from "./helpers/openDevDataPage";

const LOCKED_BLOCK = {
  type: "mystery",
  id: "00000000-0000-4000-8000-000000000003",
  more: 1,
};

const BLOCKS = [
  {
    type: "paragraph",
    id: "00000000-0000-4000-8000-000000000001",
    content: [{ type: "text", text: "Above" }],
  },
  {
    type: "gadget",
    id: "00000000-0000-4000-8000-000000000002",
    kind: "sample",
    settings: {},
  },
  // A type this version does not know, as a newer version could store it.
  LOCKED_BLOCK,
];

test.describe("Data page: gadgets among text", () => {
  test("a gadget stays as it is while the page around it changes", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: BLOCKS,
    });
    const text = page.getByLabel("Page content");
    const gadget = text.locator("[data-page-gadget]");
    const button = gadget.getByRole("button", { name: /Pressed/ });
    const drawCount = gadget.locator("[data-draw-count]");
    const selected = text.locator(
      "[data-page-gadget].ProseMirror-selectednode",
    );
    await expect(drawCount).not.toBeEmpty();

    await test.step("typing does not draw it again", async () => {
      const before = await drawCount.textContent();
      await text.getByText("Above").click();
      await page.keyboard.type(" and more words");
      await expect(drawCount).toHaveText(before ?? "");
    });

    await test.step("a click inside belongs to it, Escape selects it", async () => {
      await button.click();
      await expect(button).toHaveText("Pressed 1 times");
      await expect(selected).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(selected).toHaveCount(1);
      await page.keyboard.press("Tab");
      await expect(button).toBeFocused();
      await page.keyboard.press("Escape");
    });

    await test.step("cutting copies it, leaves it, and says so", async () => {
      await page.keyboard.press("ControlOrMeta+x");
      await expect(
        page.getByText("Copied. It stays here until you delete it."),
      ).toBeVisible();
      await expect(selected).toHaveCount(1);
    });

    await test.step("undo brings back the same live gadget", async () => {
      await page.keyboard.press("Backspace");
      await expect(gadget).toHaveCount(0);
      await page.keyboard.press("ControlOrMeta+z");
      await expect(button).toHaveText("Pressed 1 times");
    });

    await test.step("a block it cannot read is kept as it is", async () => {
      await expect(
        page.getByText("This part can't be changed here."),
      ).toBeVisible();
      expect((await devPage.read()).blocks.at(-1)).toEqual(LOCKED_BLOCK);
    });
  });

  test("an input method cannot write while a gadget is selected", async ({
    page,
    browserName,
    e2eWorkerDb,
  }) => {
    test.skip(browserName !== "chromium", "Only Chromium can simulate one");
    await openDevDataPage(page, { e2eWorkerDb, blocks: BLOCKS });
    const text = page.getByLabel("Page content");
    const line = text.locator("> p");
    const selected = text.locator(
      "[data-page-gadget].ProseMirror-selectednode",
    );
    const inputMethod = await page.context().newCDPSession(page);
    const compose = async () => {
      await inputMethod.send("Input.imeSetComposition", {
        text: "ni",
        selectionStart: 2,
        selectionEnd: 2,
      });
      await inputMethod.send("Input.insertText", { text: "你好" });
    };

    await line.click();
    await page.keyboard.press("End");
    await compose();
    await expect(line).toHaveText("Above你好");

    await text.getByRole("button", { name: /Pressed/ }).click();
    await page.keyboard.press("Escape");
    await expect(selected).toHaveCount(1);
    await compose();
    await expect(selected).toHaveCount(1);
    await expect(line).toHaveText("Above你好");
  });
});
