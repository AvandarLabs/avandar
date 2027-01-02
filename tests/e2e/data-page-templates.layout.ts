import { expect, test } from "./fixtures/e2e.fixture";
import { readDraft } from "./helpers/dataPageHelpers";
import { saved, createPage } from "./helpers/dataPageTemplateChecks";
import { deleteDataPagesByIds } from "./helpers/seedDataPage";
import { signInToDataPageWorkspace } from "./helpers/signInToDataPageWorkspace";
import { createSupabaseAdminClient } from "./helpers/supabaseAdminClient";
import { LONG_WAIT } from "./helpers/timeouts";
import type { Locator } from "@playwright/test";

async function expectWidth({
  locator,
  width,
}: {
  locator: Locator;
  width: number;
}): Promise<void> {
  await expect
    .poll(async () => {
      return (await locator.boundingBox())?.width;
    })
    .toBeCloseTo(width, 0);
}

test.describe("Data page templates and setup", () => {
  test("narrow wide blocks and page setup retain their dimensions and date", async ({
    page,
    e2eWorkerDb,
  }) => {
    const admin = createSupabaseAdminClient();
    const ids: string[] = [];
    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.addInitScript(() => {
        return localStorage.setItem("ava.chat.aside.isOpen", "false");
      });
      await signInToDataPageWorkspace({
        page,
        options: {
          ...e2eWorkerDb.primaryUser,
          workspaceSlug: e2eWorkerDb.workspaceSlug,
        },
      });
      const id = await createPage({ page, ids });
      await page.getByLabel("Page title").fill("Article");
      await page.getByRole("button", { name: "Page setup" }).click();
      await page.getByRole("radio", { name: /Narrow/ }).click();
      await page.getByRole("radio", { name: "Ocean" }).click();
      await page.keyboard.press("Escape");
      await page.getByLabel("Page title").press("Enter");
      await page.keyboard.type("/");
      await page.getByRole("option", { name: "Chart", exact: true }).click();
      const frame = page.locator("[data-page-width]");
      const content = page.getByLabel("Page content");
      const chart = content.locator("[data-page-gadget]").first();
      await expect(frame).toHaveCSS("background-color", "rgb(244, 248, 251)");
      await expectWidth({ locator: content, width: 680 });
      await expectWidth({ locator: chart, width: 680 });
      const [groundBox, slateBox] = await Promise.all([
        frame.boundingBox(),
        frame.evaluate((element) => {
          let ancestor = element.parentElement;
          while (
            ancestor &&
            getComputedStyle(ancestor).display === "contents"
          ) {
            ancestor = ancestor.parentElement;
          }
          if (!ancestor) {
            throw new Error("No measurable page container");
          }
          const { x, width } = ancestor.getBoundingClientRect();
          return { x, width };
        }),
      ]);
      expect(groundBox!.x).toBeCloseTo(slateBox!.x, 0);
      expect(groundBox!.x + groundBox!.width).toBeCloseTo(
        slateBox!.x + slateBox!.width,
        0,
      );
      await chart.getByRole("button").first().focus();
      await page.keyboard.press("Escape");
      await page.keyboard.press("Shift+F10");
      const menu = page.getByRole("menu", { name: "Block options" });
      const wide = menu.getByRole("menuitemcheckbox", {
        name: "Wider than the text",
      });
      await expect(wide).toHaveAttribute("aria-checked", "false");
      await wide.click();
      await expect(menu).toBeVisible();
      await expect(wide).toHaveAttribute("aria-checked", "true");
      await expectWidth({ locator: chart, width: 880 });
      const [columnBox, chartBox] = await Promise.all([
        content.boundingBox(),
        chart.boundingBox(),
      ]);
      expect(
        Math.abs(
          columnBox!.x +
            columnBox!.width / 2 -
            chartBox!.x -
            chartBox!.width / 2,
        ),
      ).toBeLessThanOrEqual(1);
      await wide.click();
      await expect(wide).toHaveAttribute("aria-checked", "false");
      await expectWidth({ locator: chart, width: 680 });
      await wide.click();
      await expect(wide).toHaveAttribute("aria-checked", "true");
      await expectWidth({ locator: chart, width: 880 });
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Page setup" }).click();
      await page.getByRole("radio", { name: /Standard/ }).click();
      await expectWidth({ locator: chart, width: 880 });
      await expectWidth({ locator: content, width: 880 });
      const [standardColumn, standardChart] = await Promise.all([
        content.boundingBox(),
        chart.boundingBox(),
      ]);
      expect(
        Math.abs(standardColumn!.x - standardChart!.x),
      ).toBeLessThanOrEqual(1);
      await page.getByRole("switch", { name: "Author and date" }).check();
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Use today" }).click();
      const date = await page.getByLabel("Date").inputValue();
      expect(date).not.toBe("");
      await expect
        .poll(
          async () => {
            return (await readDraft({ admin, dataPageId: id })).header.date;
          },
          { timeout: LONG_WAIT },
        )
        .toBe(date);
      await saved(page);
      await page.reload();
      await expect(page.getByLabel("Date")).toHaveValue(date);
    } finally {
      await deleteDataPagesByIds({ admin, dataPageIds: ids });
    }
  });

  [1440, 1920].forEach((viewport) => {
    test(`paragraphs remain readable at every width at ${viewport}px`, async ({
      page,
      e2eWorkerDb,
    }) => {
      const admin = createSupabaseAdminClient();
      const ids: string[] = [];
      try {
        await page.setViewportSize({ width: viewport, height: 900 });
        await signInToDataPageWorkspace({
          page,
          options: {
            ...e2eWorkerDb.primaryUser,
            workspaceSlug: e2eWorkerDb.workspaceSlug,
          },
        });
        await createPage({ page, ids });
        await page.getByLabel("Page title").press("Enter");
        await page.keyboard.type("Words ".repeat(66) + "word".repeat(1));
        const paragraph = page
          .getByLabel("Page content")
          .locator("> p")
          .first();
        for (const width of ["Narrow", "Standard", "Full window"]) {
          await page.getByRole("button", { name: "Page setup" }).click();
          await page.getByRole("radio", { name: new RegExp(width) }).click();
          await page.keyboard.press("Escape");
          const metrics = await paragraph.evaluate((element) => {
            return {
              width: element.getBoundingClientRect().width,
              font: parseFloat(getComputedStyle(element).fontSize),
            };
          });
          expect(metrics.width).toBeLessThanOrEqual(38 * metrics.font + 1);
        }
      } finally {
        await deleteDataPagesByIds({ admin, dataPageIds: ids });
      }
    });
  });
});
