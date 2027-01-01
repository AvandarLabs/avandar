/** Filter lists remain reachable and dismissible in the editor and reader. */
import { expect, test } from "./fixtures/e2e.fixture";
import { seedDataPageWithDraft } from "./helpers/dataPageHelpers";
import { deleteDataPagesByIds } from "./helpers/seedDataPage";
import { createSupabaseAdminClient, getWorkspaceIdBySlug } from "./helpers/supabaseAdminClient";
import { countHeldData, holdData, installDataHold, releaseData } from "./helpers/pageFilters/dataHoldHelpers";
import { getPageFilterBlock } from "./helpers/pageFilters/pageFilterBlocksHelpers";
import { addCountyFilter } from "./helpers/pageFilters/pageFilterControlsHelpers";
import { setUpPageFilterSuite } from "./helpers/pageFilters/setUpPageFilterSuite";
import { CASE_ROWS, KERN_TOTAL } from "./helpers/pageFilters/pageFilterRowsHelpers";
import { MEDIUM_WAIT } from "./helpers/timeouts";
import type { Page } from "@playwright/test";

test.describe("page filter lists", () => {
  const { withPage } = setUpPageFilterSuite({
    caseRows: [
      ...CASE_ROWS,
      ...Array.from({ length: 60 }, (_, index) => ({
        county: `ZZ County ${String(index).padStart(2, "0")}`,
        date: "2020-01-01",
        cases: 0,
      })),
    ],
  });

  test("pressing page content closes the county list and reveals the result", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPage({ browser, baseURL, e2eWorkerDb, run: async (page) => {
      await page.setViewportSize({ width: 1360, height: 900 });
      await addCountyFilter(page);
      await page.getByRole("option", { name: "Kern", exact: true }).click();
      const list = page.getByRole("dialog", { name: "county", exact: true });
      await expect(list).toBeVisible();
      const total = getPageFilterBlock({ page, name: "total" });
      await expect(total.getByText(String(KERN_TOTAL))).toBeVisible({ timeout: MEDIUM_WAIT });
      await getPageFilterBlock({ page, name: "doses" })
        .getByText("Not filtered by county.")
        .click();
      await expect(list).toBeHidden();
      await expect(total.getByText(String(KERN_TOTAL))).toBeVisible();
    } });
  });

  test("opening another chooser closes the county list", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPage({ browser, baseURL, e2eWorkerDb, run: async (page) => {
      await page.setViewportSize({ width: 1360, height: 900 });
      await addCountyFilter(page);
      const list = page.getByRole("dialog", { name: "county", exact: true });
      await expect(list).toBeVisible();
      await page.getByRole("button", { name: "Add page filter" }).click();
      await expect(list).toBeHidden();
      await expect(page.getByRole("dialog", { name: "Filter this page by" })).toBeVisible();
    } });
  });

  test("a nested field list preserves settings and Escape returns focus", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPage({ browser, baseURL, e2eWorkerDb, run: async (page) => {
      await page.setViewportSize({ width: 1360, height: 900 });
      const total = getPageFilterBlock({ page, name: "total" });
      await total.getByRole("button", { name: "Edit number" }).click();
      const trigger = page.getByRole("button", { name: "Only for this block" });
      await trigger.click();
      const list = page.getByRole("dialog", { name: "Filter this block by" });
      await expect(list.getByRole("option", { name: /^county/ }).first()).toBeVisible();
      await list.getByText("Filter this block by", { exact: true }).click({ timeout: 5000 });
      await expect(trigger).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(list).toBeHidden();
      await expect(trigger).toBeFocused();
    } });
  });

  test("opening number settings closes an open county list", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPage({ browser, baseURL, e2eWorkerDb, run: async (page) => {
      await page.setViewportSize({ width: 1360, height: 900 });
      await addCountyFilter(page);
      const list = page.getByRole("dialog", { name: "county", exact: true });
      await getPageFilterBlock({ page, name: "total" })
        .getByRole("button", { name: "Edit number" }).click();
      await expect(list).toBeHidden();
      await expect(page.getByRole("button", { name: "Only for this block" })).toBeVisible();
    } });
  });

  test("a field list near the bottom keeps its last option in view", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPage({ browser, baseURL, e2eWorkerDb, run: async (page) => {
      await page.setViewportSize({ width: 1360, height: 900 });
      const doses = getPageFilterBlock({ page, name: "doses" });
      await doses.evaluate((element) => element.scrollIntoView({ block: "end" }));
      await doses.getByRole("button", { name: "Edit chart" }).click();
      await page.getByRole("button", { name: "Only for this block" }).click();
      const list = page.getByRole("dialog", { name: "Filter this block by" });
      const last = list.getByRole("option", { name: /^detail_10/ });
      await expect(last).toBeVisible({ timeout: MEDIUM_WAIT });
      await expect(list).toBeInViewport({ ratio: 0.99 });
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport({ ratio: 0.99 });
    } });
  });

  const PHONE_LONG_NAME = "Reporting jurisdiction ".padEnd(60, "x");

  async function withPhone(
    options: Omit<Parameters<typeof withPage>[0], "run" | "hasTouch"> & {
      count?: number;
      run: (page: Page) => Promise<void>;
    },
  ): Promise<void> {
    await withPage({
      ...options,
      hasTouch: true,
      run: async (editor, devPage) => {
        await addCountyFilter(editor);
        await editor.keyboard.press("Escape");
        const document = await devPage.read();
        const county = document.filters[0]!;
        const longName = PHONE_LONG_NAME;
        const count = options.count ?? 9;
        document.filters = Array.from({ length: count }, (_, index) => ({
          ...county,
          id: crypto.randomUUID(),
          label: index === 0 ? longName : `County ${index + 1} ${"x".repeat(48)}`,
          defaults: [0, count - 2, count - 1].includes(index) ? ["Kern"] : [],
        }));
        const admin = createSupabaseAdminClient();
        const workspaceId = await getWorkspaceIdBySlug({
          supabaseAdminClient: admin,
          slug: options.e2eWorkerDb.workspaceSlug,
        });
        const id = await seedDataPageWithDraft({
          admin,
          workspaceId,
          ownerEmail: options.e2eWorkerDb.primaryUser.email,
          document,
        });
        try {
          const page = await editor.context().newPage();
          await page.setViewportSize({ width: 375, height: 667 });
          await installDataHold(page);
          await page.goto(`/${options.e2eWorkerDb.workspaceSlug}/dashboards/preview/${id}`);
          const bar = page.getByRole("group", { name: "Page filters" });
          await expect(bar).toBeVisible({ timeout: MEDIUM_WAIT });
          await options.run(page);
        } finally {
          await deleteDataPagesByIds({ admin, dataPageIds: [id] });
        }
      },
    });
  }

  test("phone touch outside closes the value list", async ({ browser, baseURL, e2eWorkerDb }) => {
    await withPhone({ browser, baseURL, e2eWorkerDb, run: async (page) => {
      const chip = page.getByRole("button", { name: `${PHONE_LONG_NAME}, Kern` });
      await chip.tap();
      const list = page.getByRole("dialog", { name: PHONE_LONG_NAME, exact: true });
      await list.getByRole("option", { name: "Orange", exact: true }).tap();
      await page.getByRole("heading", { name: "Test page" }).tap();
      await expect(list).toBeHidden();
    } });
  });

  test("a phone value list fits as many delayed values arrive", async ({ browser, baseURL, e2eWorkerDb }) => {
    await withPhone({ browser, baseURL, e2eWorkerDb, run: async (page) => {
      await page.getByRole("button", { name: `${PHONE_LONG_NAME}, Kern` }).tap();
      const list = page.getByRole("dialog", { name: PHONE_LONG_NAME, exact: true });
      const search = list.getByRole("combobox", { name: `Search ${PHONE_LONG_NAME}` });
      await expect(list.getByRole("option", { name: "Orange", exact: true })).toBeVisible({ timeout: MEDIUM_WAIT });
      await search.fill("Orange");
      await expect(list.getByRole("option", { name: "Orange", exact: true })).toBeVisible({ timeout: MEDIUM_WAIT });
      await holdData({ page, text: "'%ZZ%'" });
      await search.fill("ZZ");
      await expect.poll(async () => countHeldData(page), { timeout: MEDIUM_WAIT }).toBeGreaterThan(0);
      await releaseData(page);
      const last = list.getByRole("option", { name: "ZZ County 59", exact: true });
      await expect(last).toBeVisible({ timeout: MEDIUM_WAIT });
      await expect(list).toBeInViewport({ ratio: 0.99 });
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport({ ratio: 0.99 });
    } });
  });

  test("the phone reader fits the bar and Reset in two lines", async ({ browser, baseURL, e2eWorkerDb }) => {
    await withPhone({ browser, baseURL, e2eWorkerDb, run: async (page) => {
      const bar = page.getByRole("group", { name: "Page filters" });
          await bar.getByRole("button", { name: `Clear ${PHONE_LONG_NAME}` }).tap();
          const reset = bar.getByRole("button", { name: "Reset" });
          await expect(reset).toBeVisible();
          await expect(bar.getByRole("button", { name: /more/ })).toBeVisible();
          const rows = await bar.evaluate((element) => {
            const boxes = Array.from(element.children)
              .filter((child) => child.matches("[data-choosable-filter-chip], button"))
              .map((child) => child.getBoundingClientRect());
            const centers: number[] = [];
            boxes.forEach((box) => {
              const center = box.top + box.height / 2;
              if (!centers.some((row) => Math.abs(row - center) < 10)) {
                centers.push(center);
              }
            });
            return centers;
          });
          expect(rows.length).toBeLessThanOrEqual(2);
    } });
  });

  test("four long phone filters and Reset fit in two lines", async ({ browser, baseURL, e2eWorkerDb }) => {
    await withPhone({ browser, baseURL, e2eWorkerDb, count: 4, run: async (page) => {
      const bar = page.getByRole("group", { name: "Page filters" });
          await bar.getByRole("button", { name: `Clear ${PHONE_LONG_NAME}` }).tap();
          const reset = bar.getByRole("button", { name: "Reset" });
          await expect(reset).toBeVisible();
          const rows = await bar.evaluate((element) => {
            const boxes = Array.from(element.children)
              .filter((child) => child.matches("[data-choosable-filter-chip], button"))
              .map((child) => child.getBoundingClientRect());
            const centers: number[] = [];
            boxes.forEach((box) => {
              const center = box.top + box.height / 2;
              if (!centers.some((row) => Math.abs(row - center) < 10)) {
                centers.push(center);
              }
            });
            return centers;
          });
          expect(rows.length).toBeLessThanOrEqual(2);
    } });
  });

  test("the phone reader keeps chip order and focus after clearing", async ({ browser, baseURL, e2eWorkerDb }) => {
    await withPhone({ browser, baseURL, e2eWorkerDb, run: async (page) => {
      const bar = page.getByRole("group", { name: "Page filters" });
          await bar.getByRole("button", { name: `Clear ${PHONE_LONG_NAME}` }).tap();
          const reset = bar.getByRole("button", { name: "Reset" });
          await expect(reset).toBeVisible();
          await expect(bar.getByRole("button", { name: /more/ })).toBeVisible();
          const shownBefore = await bar.locator("[data-filter-chip]").evaluateAll((chips) => {
            return chips.map((chip) => chip.getAttribute("data-filter-chip"));
          });
          const chip = bar.locator("[data-filter-chip]").last();
          const label = (await chip.getAttribute("aria-label"))!.replace(/, Kern$/, "");
          await chip.tap();
          const list = page.getByRole("dialog", { name: label, exact: true });
          await expect(list).toBeVisible();
          await list.getByRole("combobox", { name: `Search ${label}` }).tap();
          await page.keyboard.press("Escape");
          await bar.getByRole("button", { name: `Clear ${label}` }).tap();
          await expect(bar.getByRole("button", { name: `${label}, All` })).toBeFocused();
          await expect.poll(async () => {
            return bar.locator("[data-filter-chip]").evaluateAll((chips) => {
              return chips.map((item) => item.getAttribute("data-filter-chip"));
            });
          }).toEqual(shownBefore);
    } });
  });

});
