import { expect, test } from "./fixtures/e2e.fixture";
import { tabTo, createPage } from "./helpers/dataPageTemplateChecks";
import { deleteDataPagesByIds } from "./helpers/seedDataPage";
import { signInToDataPageWorkspace } from "./helpers/signInToDataPageWorkspace";
import { createSupabaseAdminClient } from "./helpers/supabaseAdminClient";
import type { Page } from "@playwright/test";

async function _expectHeaderFieldsToWrap(page: Page): Promise<void> {
  for (const label of ["Page title", "Subtitle", "Author", "Date"]) {
    const field = page.getByRole("textbox", { name: label, exact: true });
    const value = `${label} for the annual community program report `
      .repeat(12)
      .trim();
    await field.fill(value);
    await expect(field).toHaveValue(value);
  }

  for (const label of ["Page title", "Subtitle", "Author", "Date"]) {
    const field = page.getByRole("textbox", { name: label, exact: true });
    const metrics = await field.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        width: bounds.width,
        height: bounds.height,
        font: Number.parseFloat(style.fontSize),
        lineHeight: Number.parseFloat(style.lineHeight),
      };
    });
    expect
      .soft(metrics.width, `${label} line width`)
      .toBeLessThanOrEqual(38 * metrics.font + 1);
    expect
      .soft(metrics.height, `${label} wraps`)
      .toBeGreaterThan(1.5 * metrics.lineHeight);
  }
}

test.describe("Data page templates and setup", () => {
  [
    { viewport: 1440, width: "Standard" },
    { viewport: 1920, width: "Full window" },
  ].forEach(({ viewport, width }) => {
    test(`header text stays within 38em at ${viewport}px in ${width}`, async ({
      page,
      e2eWorkerDb,
    }) => {
      const admin = createSupabaseAdminClient();
      const ids: string[] = [];
      try {
        await page.setViewportSize({ width: viewport, height: 900 });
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
        await createPage({ page, ids });
        await page.getByRole("button", { name: "Page setup" }).click();
        await page
          .getByRole("radio", { name: new RegExp(`^${width}`) })
          .click();
        await page.getByRole("switch", { name: "Subtitle" }).check();
        await page.getByRole("switch", { name: "Author and date" }).check();
        await page.keyboard.press("Escape");

        await _expectHeaderFieldsToWrap(page);
      } finally {
        await deleteDataPagesByIds({ admin, dataPageIds: ids });
      }
    });
  });

  test("template and page width are selectable with the keyboard", async ({
    page,
    e2eWorkerDb,
    browserName,
  }) => {
    const admin = createSupabaseAdminClient();
    const ids: string[] = [];
    try {
      await signInToDataPageWorkspace({
        page,
        options: {
          ...e2eWorkerDb.primaryUser,
          workspaceSlug: e2eWorkerDb.workspaceSlug,
        },
      });
      await createPage({ page, ids });
      const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
      await tabTo({
        page,
        target: page.getByRole("button", { name: /Article or blog post/ }),
        tab,
      });
      await page.keyboard.press("Enter");
      await tabTo({
        page,
        target: page.getByRole("button", { name: "Page setup" }),
        tab: browserName === "firefox" ? "Shift+Tab" : tab,
      });
      await page.keyboard.press("Enter");
      const narrow = page.getByRole("radio", { name: /Narrow/ });
      await tabTo({ page, target: narrow, tab });
      await page.keyboard.press("ArrowDown");
      await expect(
        page.getByRole("radio", { name: /Standard/ }),
      ).toHaveAttribute("aria-checked", "true");
    } finally {
      await deleteDataPagesByIds({ admin, dataPageIds: ids });
    }
  });
});
