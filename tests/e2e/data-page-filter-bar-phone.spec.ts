/** Filter lists remain reachable and dismissible in the editor and reader. */
import { expect, test } from "./fixtures/e2e.fixture";
import {
  countHeldData,
  holdData,
  releaseData,
} from "./helpers/pageFilters/dataHoldHelpers";
import { getPageFilterBlock } from "./helpers/pageFilters/pageFilterBlocksHelpers";
import { addCountyFilter } from "./helpers/pageFilters/pageFilterControlsHelpers";
import {
  CASE_ROWS,
  KERN_TOTAL,
} from "./helpers/pageFilters/pageFilterRowsHelpers";
import { setUpPageFilterSuite } from "./helpers/pageFilters/setUpPageFilterSuite";
import {
  PHONE_LONG_NAME,
  withPhoneFilters,
} from "./helpers/pageFilters/withPhoneFilters";
import { MEDIUM_WAIT } from "./helpers/timeouts";

test.describe("page filter lists", () => {
  const { withPage } = setUpPageFilterSuite({
    caseRows: [
      ...CASE_ROWS,
      ...Array.from({ length: 60 }, (_, index) => {
        return {
          county: `ZZ County ${String(index).padStart(2, "0")}`,
          date: "2020-01-01",
          cases: 0,
        };
      }),
    ],
  });

  test("pressing page content closes the county list and reveals the result", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        await page.setViewportSize({ width: 1360, height: 900 });
        await addCountyFilter(page);
        await page.getByRole("option", { name: "Kern", exact: true }).click();
        const list = page.getByRole("dialog", { name: "county", exact: true });
        await expect(list).toBeVisible();
        const total = getPageFilterBlock({ page, name: "total" });
        await expect(total.getByText(String(KERN_TOTAL))).toBeVisible({
          timeout: MEDIUM_WAIT,
        });
        await getPageFilterBlock({ page, name: "doses" })
          .getByText("Not filtered by county.")
          .click();
        await expect(list).toBeHidden();
        await expect(total.getByText(String(KERN_TOTAL))).toBeVisible();
      },
    });
  });

  test("opening another chooser closes the county list", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        await page.setViewportSize({ width: 1360, height: 900 });
        await addCountyFilter(page);
        const list = page.getByRole("dialog", { name: "county", exact: true });
        await expect(list).toBeVisible();
        await page.getByRole("button", { name: "Add page filter" }).click();
        await expect(list).toBeHidden();
        await expect(
          page.getByRole("dialog", { name: "Filter this page by" }),
        ).toBeVisible();
      },
    });
  });

  test("a nested field list preserves settings and Escape returns focus", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        await page.setViewportSize({ width: 1360, height: 900 });
        const total = getPageFilterBlock({ page, name: "total" });
        await total.getByRole("button", { name: "Edit number" }).click();
        const trigger = page.getByRole("button", {
          name: "Only for this block",
        });
        await trigger.click();
        const list = page.getByRole("dialog", { name: "Filter this block by" });
        await expect(
          list.getByRole("option", { name: /^county/ }).first(),
        ).toBeVisible();
        await list
          .getByText("Filter this block by", { exact: true })
          .click({ timeout: 5000 });
        await expect(trigger).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(list).toBeHidden();
        await expect(trigger).toBeFocused();
      },
    });
  });

  test("opening number settings closes an open county list", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        await page.setViewportSize({ width: 1360, height: 900 });
        await addCountyFilter(page);
        const list = page.getByRole("dialog", { name: "county", exact: true });
        await getPageFilterBlock({ page, name: "total" })
          .getByRole("button", { name: "Edit number" })
          .click();
        await expect(list).toBeHidden();
        await expect(
          page.getByRole("button", { name: "Only for this block" }),
        ).toBeVisible();
      },
    });
  });

  test("a field list near the bottom keeps its last option in view", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        await page.setViewportSize({ width: 1360, height: 900 });
        const doses = getPageFilterBlock({ page, name: "doses" });
        await doses.evaluate((element) => {
          return element.scrollIntoView({ block: "end" });
        });
        await doses.getByRole("button", { name: "Edit chart" }).click();
        await page.getByRole("button", { name: "Only for this block" }).click();
        const list = page.getByRole("dialog", { name: "Filter this block by" });
        const last = list.getByRole("option", { name: /^detail_10/ });
        await expect(last).toBeVisible({ timeout: MEDIUM_WAIT });
        await expect(list).toBeInViewport({ ratio: 0.99 });
        await last.scrollIntoViewIfNeeded();
        await expect(last).toBeInViewport({ ratio: 0.99 });
      },
    });
  });

  test("a phone reader folds expanded filters after choosing and pressing the page", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPhoneFilters({
      withPage,
      browser,
      baseURL,
      e2eWorkerDb,
      emptyDefaults: true,
      run: async (page) => {
        const bar = page.getByRole("group", { name: "Page filters" });
        const initialHeight = (await bar.boundingBox())!.height;
        await bar.getByRole("button", { name: /more/ }).tap();
        const label = `County 7 ${"x".repeat(48)}`;
        const chip = bar.getByRole("button", { name: `${label}, All` });
        await chip.tap();
        const list = page.getByRole("dialog", { name: label, exact: true });
        await list.getByRole("option", { name: "Kern", exact: true }).tap();
        await expect(list).toBeVisible();
        await page.getByRole("heading", { name: "Test page" }).tap();
        await expect(list).toBeHidden();
        await expect(
          bar.getByRole("button", { name: `${label}, Kern` }),
        ).toBeVisible();
        await expect
          .poll(async () => {
            return (await bar.boundingBox())!.height;
          })
          .toBeLessThanOrEqual(initialHeight + 1);
        await expect(bar.locator("[data-filter-chip]").first()).toHaveAccessibleName(
          `${label}, Kern`,
        );
      },
    });
  });

  test("a reader filter list fits a 599 px page", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPhoneFilters({
      withPage,
      browser,
      baseURL,
      e2eWorkerDb,
      count: 3,
      emptyDefaults: true,
      run: async (page) => {
        await page.setViewportSize({ width: 599, height: 800 });
        await page.getByRole("button", { name: `${PHONE_LONG_NAME}, All` }).tap();
        const list = page.getByRole("dialog", { name: PHONE_LONG_NAME });
        await expect(async () => {
          const box = (await list.boundingBox())!;
          expect(Math.abs(box.width - 567)).toBeLessThanOrEqual(1);
          expect(Math.abs(box.x - 16)).toBeLessThanOrEqual(1);
        }).toPass({ timeout: MEDIUM_WAIT });
      },
    });
  });

  test("phone touch outside closes the value list", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPhoneFilters({
      withPage,
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        const chip = page.getByRole("button", {
          name: `${PHONE_LONG_NAME}, Kern`,
        });
        await chip.tap();
        const list = page.getByRole("dialog", {
          name: PHONE_LONG_NAME,
          exact: true,
        });
        await list.getByRole("option", { name: "Orange", exact: true }).tap();
        await page.getByRole("heading", { name: "Test page" }).tap();
        await expect(list).toBeHidden();
      },
    });
  });

  test("a phone value list fits as many delayed values arrive", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPhoneFilters({
      withPage,
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        await page
          .getByRole("button", { name: `${PHONE_LONG_NAME}, Kern` })
          .tap();
        const list = page.getByRole("dialog", {
          name: PHONE_LONG_NAME,
          exact: true,
        });
        const search = list.getByRole("combobox", {
          name: `Search ${PHONE_LONG_NAME}`,
        });
        await expect(
          list.getByRole("option", { name: "Orange", exact: true }),
        ).toBeVisible({ timeout: MEDIUM_WAIT });
        await search.fill("Orange");
        await expect(
          list.getByRole("option", { name: "Orange", exact: true }),
        ).toBeVisible({ timeout: MEDIUM_WAIT });
        await holdData({ page, text: "'%ZZ%'" });
        await search.fill("ZZ");
        await expect
          .poll(
            async () => {
              return countHeldData(page);
            },
            { timeout: MEDIUM_WAIT },
          )
          .toBeGreaterThan(0);
        await releaseData(page);
        const last = list.getByRole("option", {
          name: "ZZ County 59",
          exact: true,
        });
        await expect(last).toBeVisible({ timeout: MEDIUM_WAIT });
        await expect(list).toBeInViewport({ ratio: 0.99 });
        await last.scrollIntoViewIfNeeded();
        await expect(last).toBeInViewport({ ratio: 0.99 });
      },
    });
  });

  test("the phone reader fits the bar and Reset in two lines", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPhoneFilters({
      withPage,
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        const bar = page.getByRole("group", { name: "Page filters" });
        await bar
          .getByRole("button", { name: `Clear ${PHONE_LONG_NAME}` })
          .tap();
        const reset = bar.getByRole("button", { name: "Reset" });
        await expect(reset).toBeVisible();
        await expect(bar.getByRole("button", { name: /more/ })).toBeVisible();
        const rows = await bar.evaluate((element) => {
          const boxes = Array.from(element.children)
            .filter((child) => {
              return child.matches("[data-choosable-filter-chip], button");
            })
            .map((child) => {
              return child.getBoundingClientRect();
            });
          const centers: number[] = [];
          boxes.forEach((box) => {
            const center = box.top + box.height / 2;
            if (
              !centers.some((row) => {
                return Math.abs(row - center) < 10;
              })
            ) {
              centers.push(center);
            }
          });
          return centers;
        });
        expect(rows.length).toBeLessThanOrEqual(2);
      },
    });
  });

  test("four long phone filters and Reset fit in two lines", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPhoneFilters({
      withPage,
      browser,
      baseURL,
      e2eWorkerDb,
      count: 4,
      run: async (page) => {
        const bar = page.getByRole("group", { name: "Page filters" });
        await bar
          .getByRole("button", { name: `Clear ${PHONE_LONG_NAME}` })
          .tap();
        const reset = bar.getByRole("button", { name: "Reset" });
        await expect(reset).toBeVisible();
        const rows = await bar.evaluate((element) => {
          const boxes = Array.from(element.children)
            .filter((child) => {
              return child.matches("[data-choosable-filter-chip], button");
            })
            .map((child) => {
              return child.getBoundingClientRect();
            });
          const centers: number[] = [];
          boxes.forEach((box) => {
            const center = box.top + box.height / 2;
            if (
              !centers.some((row) => {
                return Math.abs(row - center) < 10;
              })
            ) {
              centers.push(center);
            }
          });
          return centers;
        });
        expect(rows.length).toBeLessThanOrEqual(2);
      },
    });
  });

  test("the clear control accepts a touch near its top edge", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPhoneFilters({
      withPage,
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        const bar = page.getByRole("group", { name: "Page filters" });
        const clear = bar.getByRole("button", {
          name: `Clear ${PHONE_LONG_NAME}`,
        });
        const box = (await clear.boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(40);
        await page.touchscreen.tap(box.x + box.width / 2, box.y + 2);
        await expect(
          bar.getByRole("button", { name: `${PHONE_LONG_NAME}, All` }),
        ).toBeFocused();
        await expect(
          page.getByRole("dialog", { name: PHONE_LONG_NAME }),
        ).toBeHidden();
      },
    });
  });

  test("the phone reader keeps chip order and focus after clearing", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPhoneFilters({
      withPage,
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        const bar = page.getByRole("group", { name: "Page filters" });
        await bar
          .getByRole("button", { name: `Clear ${PHONE_LONG_NAME}` })
          .tap();
        const reset = bar.getByRole("button", { name: "Reset" });
        await expect(reset).toBeVisible();
        await expect(bar.getByRole("button", { name: /more/ })).toBeVisible();
        const shownBefore = await bar
          .locator("[data-filter-chip]")
          .evaluateAll((chips) => {
            return chips.map((chip) => {
              return chip.getAttribute("data-filter-chip");
            });
          });
        const chip = bar.locator("[data-filter-chip]").last();
        const label = (await chip.getAttribute("aria-label"))!.replace(
          /, Kern$/,
          "",
        );
        await chip.tap();
        const list = page.getByRole("dialog", { name: label, exact: true });
        await expect(list).toBeVisible();
        await list.getByRole("combobox", { name: `Search ${label}` }).tap();
        await page.keyboard.press("Escape");
        await bar.getByRole("button", { name: `Clear ${label}` }).tap();
        await expect(
          bar.getByRole("button", { name: `${label}, All` }),
        ).toBeFocused();
        await expect
          .poll(async () => {
            return bar.locator("[data-filter-chip]").evaluateAll((chips) => {
              return chips.map((item) => {
                return item.getAttribute("data-filter-chip");
              });
            });
          })
          .toEqual(shownBefore);
      },
    });
  });
});
