import { expect, test } from "./fixtures/e2e.fixture";
import { FOUR_GADGETS, createLayoutPage } from "./helpers/createLayoutPage";
import { dragBlock, dragMouse, getPointIn } from "./helpers/dataPageLayout";
import { openDevDataPage } from "./helpers/openDevDataPage";

test.describe("Data page: column gaps, callouts, and menus", () => {
  [
      { type: "container" as const, id: "box", surface: "info" as const, blocks: [{ type: "paragraph" as const, id: "inside", content: [{ type: "text" as const, text: "Inside" }] }] },
      { type: "paragraph" as const, id: "first", content: [{ type: "text" as const, text: "First" }] },
    ].forEach((first) => {
    test(`shows a WCAG AA focus outline on the opening-line trigger while hovered: ${first.type}`, async ({ page, e2eWorkerDb }) => {
      await openDevDataPage(page, { e2eWorkerDb, blocks: [first] });
      const button = page.getByRole("button", { name: "Write above the first block" });
      await page.getByRole("textbox", { name: "Page title" }).focus();
      await button.hover();
      await page.keyboard.press("Tab");
      await expect(button).toBeFocused();
      const originalScheme = await page.locator("html").getAttribute("data-mantine-color-scheme");
      try {
        for (const scheme of ["light", "dark"]) {
          await page.locator("html").evaluate((el, value) => { el.setAttribute("data-mantine-color-scheme", value); }, scheme);
          const result = await button.evaluate((el) => {
            const parse = (color: string) => { return color.match(/[\d.]+/g)!.map(Number); };
            const blend = (front: number[], back: number[]) => { const alpha = front[3] ?? 1; return front.slice(0, 3).map((value, index) => { return value * alpha + back[index]! * (1 - alpha); }); };
            const backgrounds: number[][] = [];
            let current: Element | null = el;
            while (current) { backgrounds.push(parse(getComputedStyle(current).backgroundColor)); current = current.parentElement; }
            const background = backgrounds.reverse().reduce((back, front) => { return blend(front, back); }, [255, 255, 255]);
            const style = getComputedStyle(el);
            const outline = blend(parse(style.outlineColor), background);
            const luminance = (rgb: number[]) => { return rgb.reduce((sum, value, index) => { const channel = value / 255; const linear = channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4; return sum + linear * [0.2126, 0.7152, 0.0722][index]!; }, 0); };
            const values = [luminance(outline), luminance(background)].sort((a, b) => { return b - a; });
            return { style: style.outlineStyle, width: parseFloat(style.outlineWidth), contrast: (values[0]! + 0.05) / (values[1]! + 0.05) };
          });
          expect(result.style).toBe("solid");
          expect(result.width).toBeGreaterThanOrEqual(2);
          expect(result.contrast).toBeGreaterThanOrEqual(3);
        }
      } finally {
        await page.locator("html").evaluate((el, value) => { if (value === null) { el.removeAttribute("data-mantine-color-scheme"); } else { el.setAttribute("data-mantine-color-scheme", value); } }, originalScheme);
      }
      await page.keyboard.press("Enter");
      await expect(page.getByRole("textbox", { name: "Opening line" })).toBeVisible();
    });
  });

  test("adds visible space above the first block of a plain untitled box", async ({ page, e2eWorkerDb }) => {
    const paragraph = (id: string) => { return { type: "paragraph" as const, id, content: [{ type: "text" as const, text: id }] }; };
    const devPage = await openDevDataPage(page, { e2eWorkerDb, blocks: [
      paragraph("above"),
      { type: "container", id: "plain-box", surface: "none", blocks: [paragraph("plain-inside")] },
      paragraph("above-row"),
      { type: "container", id: "plain-row-box", surface: "none", blocks: [{ type: "row", id: "plain-row", columns: [
        { id: "plain-one", width: 600, blocks: [paragraph("plain-left")] },
        { id: "plain-two", width: 600, blocks: [paragraph("plain-right")] },
      ] }] },
    ] });
    const layout = createLayoutPage({ page, devPage });
    const distance = async (first: string, second: string) => { return (await layout.getBlock(second).boundingBox())!.y - (await layout.getBlock(first).boundingBox())!.y; };
    const before = await distance("above", "plain-inside");
    await expect(async () => {
      await layout.getBlock("plain-inside").click();
      await page.keyboard.press("Escape");
      await expect(layout.getBlock("plain-inside")).toHaveClass(/ProseMirror-selectednode/, { timeout: 500 });
    }).toPass();
    await layout.choose("More space above");
    await expect.poll(() => { return distance("above", "plain-inside"); }).toBeCloseTo(before + 8, 1);
    await page.keyboard.press("Escape");
    await page.keyboard.press("ControlOrMeta+z");
    await expect.poll(() => { return distance("above", "plain-inside"); }).toBeCloseTo(before, 1);
    const beforeRow = await distance("above-row", "plain-left");
    await expect(async () => {
      await layout.getBlock("plain-left").click();
      await page.keyboard.press("Escape");
      await expect(layout.getBlock("plain-left")).toHaveClass(/ProseMirror-selectednode/, { timeout: 500 });
    }).toPass();
    await layout.choose("More space above");
    await expect.poll(() => { return distance("above-row", "plain-left"); }).toBeCloseTo(beforeRow + 8, 1);
    expect((await layout.getBlock("plain-left").boundingBox())!.y).toBeCloseTo((await layout.getBlock("plain-right").boundingBox())!.y, 1);
    await page.keyboard.press("Escape");
    await page.keyboard.press("ControlOrMeta+z");
    await expect.poll(() => { return distance("above-row", "plain-left"); }).toBeCloseTo(beforeRow, 1);
  });

  test("adds visible space above the first block of a callout", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        {
          type: "container",
          id: "box",
          title: "Note",
          surface: "info",
          blocks: [
            {
              type: "paragraph",
              id: "inside",
              content: [{ type: "text", text: "Inside" }],
            },
          ],
        },
        {
          type: "row",
          id: "row",
          columns: [
            {
              id: "one",
              width: 600,
              blocks: [
                {
                  type: "paragraph",
                  id: "left",
                  content: [{ type: "text", text: "Left" }],
                },
              ],
            },
            {
              id: "two",
              width: 600,
              blocks: [
                {
                  type: "paragraph",
                  id: "right",
                  content: [{ type: "text", text: "Right" }],
                },
              ],
            },
          ],
        },
      ],
    });
    const layout = createLayoutPage({ page, devPage });
    const inside = layout.getBlock("inside");
    const title = page.getByRole("textbox", { name: "Title of the box" });
    const distance = async () => {
      return (await inside.boundingBox())!.y - (await title.boundingBox())!.y;
    };
    const before = await distance();
    await inside.click();
    await page.keyboard.press("Escape");
    await layout.choose("More space above");
    await expect.poll(distance).toBeCloseTo(before + 8, 1);
    expect((await devPage.read()).blocks[0]).toMatchObject({
      blocks: [{ spaceAbove: 8 }],
    });
    await page.keyboard.press("Escape");
    await page.keyboard.press("ControlOrMeta+z");
    await expect.poll(distance).toBeCloseTo(before, 1);
    const restored = (await devPage.read()).blocks[0];
    expect(restored?.type).toBe("container");
    if (restored?.type !== "container") {
      throw new Error("Expected a callout");
    }
    const restoredInside = restored.blocks[0];
    expect(restoredInside?.type).toBe("paragraph");
    if (restoredInside?.type !== "paragraph") {
      throw new Error("Expected a paragraph");
    }
    expect(restoredInside.spaceAbove).toBeUndefined();
    await expect(async () => {
      await layout.getBlock("left").click();
      await page.keyboard.press("Escape");
      await expect(layout.getBlock("left")).toHaveClass(
        /ProseMirror-selectednode/,
        { timeout: 500 },
      );
    }).toPass();
    await layout.choose("More space above");
    const left = await layout.getBlock("left").boundingBox();
    const right = await layout.getBlock("right").boundingBox();
    expect(left!.y).toBeCloseTo(right!.y, 1);
    await expect
      .poll(async () => {
        return (await devPage.read()).blocks[1];
      })
      .toMatchObject({ spaceAbove: 8 });
    const row = (await devPage.read()).blocks[1];
    expect(row?.type).toBe("row");
    if (row?.type !== "row") {
      throw new Error("Expected a row");
    }
    const leftBlock = row.columns[0]?.blocks[0];
    expect(leftBlock?.type).toBe("paragraph");
    if (leftBlock?.type !== "paragraph") {
      throw new Error("Expected a paragraph");
    }
    expect(leftBlock.spaceAbove).toBeUndefined();
  });

  test("a gap stops at common splits, by mouse and by arrow key", async ({
    page,
    e2eWorkerDb,
  }) => {
    const [a, b] = FOUR_GADGETS;
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: [
        {
          type: "row",
          id: "row",
          columns: [
            { id: "column-1", width: 600, blocks: [a] },
            { id: "column-2", width: 600, blocks: [b] },
          ],
        },
      ],
    });
    const layout = createLayoutPage({ page, devPage });
    const gap = page.getByRole("separator", { name: /Column width/ });
    const badge = page.locator("[data-size-badge]");

    await test.step("a drag close to two thirds stops on it", async () => {
      const first = (await layout.getBlock("a").boundingBox())!;
      const second = (await layout.getBlock("b").boundingBox())!;
      const from = await getPointIn(gap, { x: 0.5, y: 0.5 });
      await dragMouse(page, {
        from,
        to: { x: from.x + (first.width + second.width) / 6 + 5, y: from.y },
        whileDragging: async () => {
          await expect(badge).toHaveText("2/3 and 1/3");
        },
      });
      await expect(badge).toHaveCount(0);
      expect(await layout.getWidths()).toEqual([[800, 400]]);
      const firstAfter = (await layout.getBlock("a").boundingBox())!;
      const secondAfter = (await layout.getBlock("b").boundingBox())!;
      expect(Math.abs(firstAfter.width - 2 * secondAfter.width)).toBeLessThan(
        1,
      );
    });

    await test.step("with Alt the gap follows an off-center press in both directions", async () => {
      const from = await getPointIn(gap, { x: 0.1, y: 0.5 });
      const center = await getPointIn(gap, { x: 0.5, y: 0.5 });
      const firstColumn = (await layout.getBlock("a").boundingBox())!;
      const secondColumn = (await layout.getBlock("b").boundingBox())!;
      const nearHalf = 5 - (firstColumn.width + secondColumn.width) / 6;
      await page.keyboard.down("Alt");
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      for (const dx of [24, nearHalf]) {
        await page.mouse.move(from.x + dx, from.y, { steps: 6 });
        await expect
          .poll(async () => {
            const current = await getPointIn(gap, { x: 0.5, y: 0.5 });
            return Math.abs(current.x - center.x - dx);
          })
          .toBeLessThan(2);
      }
      await page.mouse.up();
      await page.keyboard.up("Alt");
      const first = (await layout.getWidths())[0]?.[0];
      expect(first).not.toBe(600);
      expect(first).toBeGreaterThan(580);
      expect(first).toBeLessThan(620);
      await page.keyboard.press("ControlOrMeta+z");
      expect(await layout.getWidths()).toEqual([[800, 400]]);
    });

    await test.step("arrow keys go to the next stop, or 1%", async () => {
      await gap.focus();
      await page.keyboard.press("ArrowLeft");
      await expect(gap).toHaveAttribute("aria-valuetext", "1/2 and 1/2");
      await page.keyboard.press("Shift+ArrowRight");
      await expect(gap).toHaveAttribute("aria-valuenow", "51");
      expect(await layout.getWidths()).toEqual([[612, 588]]);
      await page.keyboard.press("Escape");
      await layout.choose("Make columns equal");
      expect(await layout.getWidths()).toEqual([[600, 600]]);
    });
  });

  test("a callout takes blocks in, and Enter leaves it", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, { e2eWorkerDb });
    const layout = createLayoutPage({ page, devPage });
    const text = page.getByLabel("Page content");

    await text.click();
    await page.keyboard.type("Before");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/callout");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Beds are full");
    await layout.expectLayout(["Before", { box: ["Beds are full"] }]);

    // The page learns about a click a moment later.
    await expect(async () => {
      await text.getByText("Before").click();
      await page.keyboard.press("Escape");
      await expect(text.locator(".ProseMirror-selectednode")).toHaveText(
        "Before",
        { timeout: 500 },
      );
    }).toPass();
    await page.keyboard.press("Alt+Shift+ArrowDown");
    await expect(page.getByText("In the callout, block 1 of 2")).toBeAttached();

    // The callout around the block, and then a line below that.
    await page.keyboard.press("Escape");
    await page.keyboard.press("Shift+F10");
    await page.getByRole("menuitemradio", { name: "Warning" }).click();
    await expect(
      page.getByRole("menuitemradio", { name: "Warning" }),
    ).toBeChecked();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Enter");
    await page.keyboard.type("After");

    await layout.expectLayout([{ box: ["Before", "Beds are full"] }, "After"]);
    expect((await devPage.read()).blocks[0]).toMatchObject({
      surface: "warning",
    });
  });

  test("Arabic mirrors dropping and moving", async ({ page, e2eWorkerDb }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: FOUR_GADGETS,
      language: "ar",
    });
    const layout = createLayoutPage({ page, devPage });

    await dragBlock(page, {
      block: layout.getBlock("b"),
      gripName: "تحريك وخيارات",
      getTarget: () => {
        return getPointIn(layout.getBlock("a"), { x: 0.03, y: 0.5 });
      },
    });

    await layout.expectLayout([{ row: [["a"], ["b"]] }, "c", "d"]);
    const first = await getPointIn(layout.getBlock("a"), { x: 0, y: 0 });
    const second = await getPointIn(layout.getBlock("b"), { x: 0, y: 0 });
    expect(first.x).toBeGreaterThan(second.x);
  });

  test("Arabic block menus show shortcut modifiers before the arrow", async ({
    page,
    e2eWorkerDb,
  }) => {
    await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: FOUR_GADGETS,
      language: "ar",
    });
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

    await page.locator('[contenteditable] [data-tile-id="a"]').hover();
    await page.getByRole("button", { name: "تحريك وخيارات" }).click();
    const menu = page.getByRole("menu", { name: "خيارات الكتلة" });
    const shortcut = menu.getByText(/↑$/);
    await expect(shortcut).toBeVisible();

    const characterPositions = await shortcut.evaluate((element) => {
      const first = element.firstChild!;
      const last = element.lastChild!;
      const length = last.textContent!.length;
      const range = document.createRange();
      range.setStart(first, 0);
      range.setEnd(first, 1);
      const modifier = range.getBoundingClientRect().left;
      range.setStart(last, length - 1);
      range.setEnd(last, length);
      return { modifier, arrow: range.getBoundingClientRect().left };
    });
    expect(characterPositions.modifier).toBeLessThan(characterPositions.arrow);
  });

  test("a disabled menu activation leaves a temporary add line in place", async ({
    page,
    e2eWorkerDb,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: FOUR_GADGETS,
    });
    const layout = createLayoutPage({ page, devPage });
    await layout.select("a");
    await page.keyboard.press("Shift+F10");
    await expect(layout.menu.locator(":focus")).toHaveCount(1);

    await layout.getBlock("a").hover();
    const add = page.getByRole("button", { name: "Add below" });
    // A semantic button activation can arrive without a pointer press.
    await add.evaluate((button) => {
      if (button instanceof HTMLElement) {
        button.click();
      }
    });
    const temporary = page.getByLabel("Page content").getByText("/", {
      exact: true,
    });
    await expect(temporary).toBeVisible();
    const disabled = layout.menu.getByRole("menuitem", {
      name: "Less space above",
    });
    await expect(disabled).toBeDisabled();

    await disabled.evaluate((button) => {
      if (button instanceof HTMLElement) {
        button.click();
      }
    });
    await expect(temporary).toBeVisible();
    await expect(layout.menu).toBeVisible();
  });

  test("columns stack on a narrow page and keep their widths", async ({
    page,
    e2eWorkerDb,
  }) => {
    const devPage = await openDevDataPage(page, {
      e2eWorkerDb,
      blocks: FOUR_GADGETS,
    });
    const layout = createLayoutPage({ page, devPage });
    await layout.dropAt("b", { on: "a", x: 0.97, y: 0.5 });

    await page.setViewportSize({ width: 500, height: 800 });

    await expect
      .poll(async () => {
        const first = await getPointIn(layout.getBlock("a"), { x: 0, y: 1 });
        const second = await getPointIn(layout.getBlock("b"), { x: 0, y: 0 });
        return second.y - first.y;
      })
      .toBeGreaterThan(0);
    await expect(
      page.getByRole("separator", { name: /Column width/ }),
    ).toBeHidden();
    expect(await layout.getWidths()).toEqual([[600, 600]]);

    await layout.dropAt("c", { on: "b", x: 0.5, y: 0.8 });
    await layout.expectLayout([{ row: [["a"], ["b", "c"]] }, "d"]);
  });
});
