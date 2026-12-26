import { expect, test } from "./fixtures/e2e.fixture";
import { openDevDataPage } from "./helpers/devDataPage";
import type { Page } from "@playwright/test";

/** What Word puts on the clipboard for a heading, a paragraph and a list. */
const WORD_HTML = `<html xmlns:o="urn:schemas-microsoft-com:office:office"><body>
<!--StartFragment-->
<h2 style="color:#2F5496">Next steps<o:p></o:p></h2>
<p class="MsoNormal">Call <b>every</b> county.<o:p></o:p></p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">·</span>By phone<o:p></o:p></p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">·</span>By mail<o:p></o:p></p>
<!--EndFragment--></body></html>`;

/** Pastes where the caret is, without the clipboard of this computer. */
async function _paste(
  options: Readonly<{ page: Page; html: string }>,
): Promise<void> {
  const { page, html } = options;
  await page.getByLabel("Page content").evaluate((element, value) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/html", value);
    const event = new Event("paste", { bubbles: true, cancelable: true });
    // Firefox empties the data of a paste event that a script makes.
    Object.defineProperty(event, "clipboardData", { value: clipboardData });
    element.dispatchEvent(event);
  }, html);
}

function _getParts(page: Page) {
  return {
    title: page.getByLabel("Page title"),
    text: page.getByLabel("Page content"),
    toolbar: page.getByRole("toolbar", { name: "Text formatting" }),
  };
}

test.describe("Data page: writing", () => {
  test("writes a page from the title down, and keeps it", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, { e2eWorkerDb });
    const { title, text } = _getParts(page);

    await test.step("starts in the title and goes on to the text", async () => {
      await expect(title).toBeFocused();
      await expect(text).toHaveRole("textbox");
      await expect(text).toHaveAccessibleName("Page content");
      await expect(text).toHaveAttribute("aria-multiline", "true");
      // Typed without a pause: no letter may end up in the wrong place.
      await page.keyboard.type("County report");
      await page.keyboard.press("Enter");
      await page.keyboard.type("First words");
    });

    await test.step("adds a heading from the menu and a list by typing", async () => {
      await page.keyboard.press("Enter");
      await page.keyboard.type("/large h");
      await expect(page.getByRole("option")).toHaveText(["Large heading#"]);
      await expect(text).toHaveRole("combobox");
      await expect(text).not.toHaveAttribute("aria-multiline");
      await page.keyboard.press("Enter");
      await expect(text).toHaveRole("textbox");
      await expect(text).toHaveAttribute("aria-multiline", "true");
      await page.keyboard.type("Cases fell");
      await page.keyboard.press("Enter");
      await page.keyboard.type("- one");
      await page.keyboard.press("Enter");
      await page.keyboard.type("two");
      await expect(text.locator("ul li")).toHaveCount(2);
    });

    await test.step("does not take an ordinary slash for a search", async () => {
      await page.keyboard.press("Enter");
      await page.keyboard.press("Enter");
      await page.keyboard.type("this and / or that");
      await expect(page.getByRole("option")).toHaveCount(0);
    });

    await test.step("pastes a section from Word as blocks", async () => {
      await page.keyboard.press("Enter");
      await _paste({ page, html: WORD_HTML });
      await expect(text.locator("strong")).toHaveText("every");
      await expect(text.locator("ul li")).toHaveCount(4);
    });

    await test.step("stores it, and opening it again changes nothing", async () => {
      await expect(page.getByText("Saved in this browser")).toBeVisible();
      const stored = await devPage.read();
      expect(stored.header.title).toBe("County report");
      expect(
        stored.blocks.map(({ type }) => {
          return type;
        }),
      ).toEqual([
        "paragraph",
        "heading",
        "list",
        "paragraph",
        "heading",
        "paragraph",
        "list",
      ]);
      await page.reload();
      await expect(title).toHaveValue("County report");
      expect(await devPage.read()).toEqual(stored);
    });
  });

  test("keeps words typed right before leaving the page", async ({
    page,
    e2eWorkerDb,
  }) => {
    await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        {
          type: "paragraph",
          id: "00000000-0000-4000-8000-000000000001",
          content: [{ type: "text", text: "Hello" }],
        },
      ],
    });
    await page.getByText("Hello", { exact: true }).click();
    await page.keyboard.press("End");
    await page.keyboard.type(" world");
    await page.reload();
    await expect(page.getByLabel("Page content")).toContainText("Hello world");
  });

  test("renders stored center and end alignment", async ({
    page,
    e2eWorkerDb,
  }) => {
    await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        {
          type: "paragraph",
          id: "00000000-0000-4000-8000-000000000001",
          align: "center",
          content: [{ type: "text", text: "Centered" }],
        },
        {
          type: "quote",
          id: "00000000-0000-4000-8000-000000000002",
          align: "end",
          cite: "Nurse",
          content: [{ type: "text", text: "At end" }],
        },
        {
          type: "list",
          id: "00000000-0000-4000-8000-000000000003",
          align: "center",
          list: { ordered: false, items: [{
            content: [{ type: "text", text: "Centered item" }],
            lists: [{ ordered: false, items: [{ content: [{ type: "text", text: "Nested item" }] }] }],
          }] },
        },
        {
          type: "list",
          id: "00000000-0000-4000-8000-000000000004",
          align: "end",
          list: { ordered: true, items: [{ content: [{ type: "text", text: "End item" }] }] },
        },
        {
          type: "list",
          id: "00000000-0000-4000-8000-000000000005",
          list: { ordered: false, items: [{ content: [{ type: "text", text: "Default item" }] }] },
        },
      ],
    });
    const text = page.getByLabel("Page content");
    await expect(text.getByText("Centered", { exact: true })).toHaveCSS("text-align", "center");
    await expect(text.getByText("Centered item", { exact: true })).toHaveCSS("text-align", "center");
    await expect(text.getByText("Nested item", { exact: true })).toHaveCSS("text-align", "center");
    const endItem = text.getByText("End item", { exact: true });
    await expect(endItem).toHaveCSS("direction", "ltr");
    await expect(endItem).toHaveCSS("text-align", /^(end|right)$/);
    await expect(endItem.locator("xpath=ancestor::ol[1]")).toHaveAttribute("data-page-align", '"end"');
    await expect(text.getByText("Default item", { exact: true })).toHaveCSS("text-align", "left");
    await expect(text.locator("blockquote")).toHaveCSS("text-align", /^(end|right)$/);
  });

  test("is written from the right in Arabic", async ({ page, e2eWorkerDb }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      language: "ar",
    });
    const text = page.locator("main [contenteditable]");
    const choices = page.getByRole("group");
    const [choicesBox, textBox] = await Promise.all([
      choices.boundingBox(),
      text.boundingBox(),
    ]);
    expect(
      Math.abs(
        choicesBox!.x + choicesBox!.width - (textBox!.x + textBox!.width),
      ),
    ).toBeLessThan(16);
    await expect(page.locator("[data-page-title]")).toBeFocused();
    await page.keyboard.type("تقرير المقاطعة");
    await page.keyboard.press("Enter");
    await page.keyboard.type("# النتائج");
    await page.keyboard.press("Enter");
    await page.keyboard.type("- واحد");
    await expect(text.locator("[data-heading='1']")).toHaveText("النتائج");

    await test.step("the grip is at the start of the line", async () => {
      await text.locator("li").hover();
      const grip = page.locator("[data-block-handles] button").last();
      const [gripBox, gripTextBox] = await Promise.all([
        grip.boundingBox(),
        text.boundingBox(),
      ]);
      expect(gripBox!.x).toBeGreaterThan(
        gripTextBox!.x + gripTextBox!.width - 1,
      );
    });

    const { header, blocks } = await devPage.read();
    expect(header.title).toBe("تقرير المقاطعة");
    expect(
      blocks.map(({ type }) => {
        return type;
      }),
    ).toEqual(["heading", "list"]);

    await test.step("a slash on a blank line opens from the right", async () => {
      await page.keyboard.press("Enter");
      await page.keyboard.press("Enter");
      await page.keyboard.type("/");
      const slash = text.locator(".suggestion");
      const menu = page.getByRole("listbox");
      await expect(menu).toBeVisible();
      const [slashBox, menuBox, slashTextBox] = await Promise.all([
        slash.boundingBox(),
        menu.boundingBox(),
        text.boundingBox(),
      ]);
      const slashEnd = slashBox!.x + slashBox!.width;
      expect(
        Math.abs(slashEnd - (slashTextBox!.x + slashTextBox!.width)),
      ).toBeLessThan(16);
      expect(Math.abs(slashEnd - (menuBox!.x + menuBox!.width))).toBeLessThan(
        16,
      );
    });

    await test.step("an inline slash keeps the surrounding block's direction", async () => {
      await page.keyboard.press("Escape");
      await page.keyboard.press("Backspace");
      await page.keyboard.type("Read /");
      await expect(page.getByRole("listbox")).toBeVisible();
      const line = text.locator("p").last();
      await expect(line).toHaveText("Read /");
      await expect(line).toHaveCSS("unicode-bidi", "plaintext");
    });
  });

  test("formats and links selected words, also from the keyboard", async ({
    page,
    e2eWorkerDb,
  }) => {
    await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        {
          type: "paragraph",
          id: "00000000-0000-4000-8000-000000000001",
          content: [{ type: "text", text: "Read this link now." }],
        },
      ],
    });
    const { text, toolbar } = _getParts(page);
    const line = text.locator("p");
    // Firefox undoes a selection made while the page is still opening.
    await expect(async () => {
      await line.dblclick({ position: { x: 12, y: 10 } });
      await expect(toolbar).toBeVisible({ timeout: 1000 });
    }).toPass();

    await test.step("makes a word bold and keeps the toolbar open", async () => {
      await toolbar.getByRole("button", { name: "Bold" }).click();
      await expect(line.locator("strong")).toHaveText("Read");
      await expect(toolbar).toBeVisible();
    });

    await test.step("links it with the keyboard alone", async () => {
      await page.keyboard.press("Alt+F10");
      await expect(toolbar.getByRole("button", { name: "Bold" })).toBeFocused();
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("Enter");
      await expect(toolbar.getByRole("textbox")).toBeFocused();
      await page.keyboard.type("nonsense");
      await page.keyboard.press("Enter");
      await expect(
        toolbar.getByText("Use a web address or an email address"),
      ).toBeVisible();
      await toolbar.getByRole("textbox").fill("example.org");
      await page.keyboard.press("Enter");
      await expect(line.locator("a")).toHaveAttribute(
        "href",
        "https://example.org",
      );
    });

    await test.step("Escape closes the toolbar, then selects the block", async () => {
      // Right after it gets the focus, the editor sets its own selection once
      // more, which undoes a key pressed within that moment.
      await expect(async () => {
        await page.keyboard.press("ArrowLeft");
        await expect(toolbar.getByRole("link", { name: "Open" })).toBeVisible({
          timeout: 500,
        });
      }).toPass();
      await page.keyboard.press("Escape");
      await expect(toolbar).toBeHidden();
      await page.keyboard.press("Escape");
      await expect(text.locator("p.ProseMirror-selectednode")).toHaveCount(1);
      await page.keyboard.type("x");
      await expect(line).toHaveText("Read this link now.");
    });

    await test.step("turns it into a quote, and back with undo", async () => {
      await line.dblclick({ position: { x: 12, y: 10 } });
      await toolbar.getByRole("button", { name: "Text", exact: true }).click();
      await page.getByRole("menuitemradio", { name: "Quote" }).click();
      await expect(text.locator("blockquote")).toHaveCount(1);
      await page.keyboard.press("ControlOrMeta+z");
      await expect(text.locator("blockquote")).toHaveCount(0);
    });
  });

  test("reopens the toolbar when the same words are selected again", async ({
    page,
    e2eWorkerDb,
  }) => {
    await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        {
          type: "paragraph",
          id: "00000000-0000-4000-8000-000000000001",
          content: [{ type: "text", text: "First second" }],
        },
      ],
    });
    const { text, toolbar } = _getParts(page);
    const line = text.locator("p");
    await line.dblclick({ position: { x: 12, y: 10 } });
    await expect(toolbar).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(toolbar).toBeHidden();
    await line.dblclick({ position: { x: 65, y: 10 } });
    await expect(toolbar).toBeVisible();
    await line.dblclick({ position: { x: 12, y: 10 } });
    await expect(toolbar).toBeVisible();
  });

  test("the plus makes a line only when something is added", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: ["First", "Second"].map((words, index) => {
        return {
          type: "paragraph",
          id: `00000000-0000-4000-8000-00000000000${index + 1}`,
          content: [{ type: "text", text: words }],
        };
      }),
    });
    const { text } = _getParts(page);
    const blocks = text.locator("> *");
    const add = page.getByRole("button", { name: "Add below" });

    await text.getByText("First").hover();
    await add.click();
    await expect(blocks).toHaveCount(3);
    await page.keyboard.press("Escape");
    await expect(blocks).toHaveCount(2);

    await text.getByText("First").hover();
    await add.click();
    await page.keyboard.type("quote");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Said");

    await expect(blocks).toHaveText(["First", "Said", "Second"]);
    expect((await devPage.read()).blocks[1]?.type).toBe("quote");
  });
});
