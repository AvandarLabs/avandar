/**
 * Page filters on the page editor's development address, from choosing a field
 * to clearing it. Each test opens its own page with the same blocks over three
 * imported datasets and adds its filters the way an author does. The numbers it
 * expects are computed from the rows written to those datasets.
 */
import { expect, test } from "./fixtures/e2e.fixture";
import {
  countHeldData,
  holdData,
  releaseData,
} from "./helpers/pageFilters/dataHoldHelpers";
import { getPageFilterBlock } from "./helpers/pageFilters/pageFilterBlocksHelpers";
import {
  addCountyFilter,
  chooseCounty,
} from "./helpers/pageFilters/pageFilterControlsHelpers";
import {
  expectLastColumn,
  expectShares,
} from "./helpers/pageFilters/pageFilterResultsHelpers";
import {
  BED_ROWS,
  BEDS_FILE,
  getMonthTotals,
  getShares,
  KERN_TOTAL,
  TOTAL,
} from "./helpers/pageFilters/pageFilterRowsHelpers";
import { setUpPageFilterSuite } from "./helpers/pageFilters/setUpPageFilterSuite";
import { tabTo } from "./helpers/tabTo";
import { MEDIUM_WAIT } from "./helpers/timeouts";

/*
 * What a block that did not follow says in Arabic. Some browsers put invisible
 * direction marks around a name in a list, and others do not.
 */
const ARABIC_COUNTY = String.raw`\p{Cf}*county\p{Cf}*`;
const NOT_FILTERED_ARABIC = `لم تتم التصفية حسب ${ARABIC_COUNTY}\\.`;
/** "Not filtered by county." and why, as the author reads it. */
const ARABIC_SKIPS = {
  beds: new RegExp(
    `${NOT_FILTERED_ARABIC}.*${ARABIC_COUNTY} في ` +
      String.raw`hospital-beds\.csv غير مرتبط بعد\.`,
    "u",
  ),
  doses: new RegExp(
    `${NOT_FILTERED_ARABIC}.*لا تحتوي هذه البيانات على ${ARABIC_COUNTY}\\.`,
    "u",
  ),
  map: new RegExp(
    `${NOT_FILTERED_ARABIC}.*` + String.raw`الخرائط لا تتبع عوامل التصفية بعد\.`,
    "u",
  ),
};

test.describe("page filters", () => {
  const { withPage } = setUpPageFilterSuite();

  test("blocks change to a chosen county only once its numbers are there", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        const total = getPageFilterBlock({ page, name: "total" });
        const months = getPageFilterBlock({ page, name: "months" });
        await expectLastColumn({ block: months, values: getMonthTotals() });
        await addCountyFilter(page);

        await holdData({ page, text: "'Kern'" });
        await chooseCounty({ page, county: "Kern" });
        await expect
          .poll(async () => {
            return countHeldData(page);
          })
          .toBeGreaterThan(0);
        await expect(
          page.getByRole("button", { name: "county, Kern" }),
        ).toBeVisible();
        await expect(total).toContainText(String(TOTAL));
        await expect(total).not.toContainText("Kern");
        await expect(months).not.toContainText("Kern");
        await releaseData(page);

        await expect(total.getByText(String(KERN_TOTAL))).toBeVisible({
          timeout: MEDIUM_WAIT,
        });
        await expect(total).toContainText("Kern");
        await expectLastColumn({
          block: months,
          values: getMonthTotals("Kern"),
        });
        await expect(months).toContainText("Kern");
      },
    });
  });

  test("a block that cannot follow a chosen county says why", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        await addCountyFilter(page);
        await chooseCounty({ page, county: "Kern" });
        await expect(getPageFilterBlock({ page, name: "beds" })).toContainText(
          `Not filtered by county. The county in ${BEDS_FILE} isn't linked yet.`,
        );
        await expect(getPageFilterBlock({ page, name: "doses" })).toContainText(
          "Not filtered by county. This data has no county.",
        );
        await expect(getPageFilterBlock({ page, name: "map" })).toContainText(
          "Not filtered by county. Maps don't follow filters yet.",
        );
      },
    });
  });

  test("a chart with its filter turned off shows every county and says so", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        await addCountyFilter(page);
        await chooseCounty({ page, county: "Kern" });
        await expectShares({ page, shares: { Kern: 100 } });
        const shares = getPageFilterBlock({ page, name: "shares" });
        await shares.getByRole("button", { name: "Edit chart" }).click();
        await expect(
          page.getByText("Filtering changes what the shares are part of."),
        ).toBeVisible();
        await page
          .getByRole("switch", { name: "Follow county" })
          .click({ force: true });
        await expectShares({ page, shares: getShares() });
        await expect(shares).toContainText(
          "Not filtered by county. It is turned off for this block.",
        );
      },
    });
  });

  test("a county without cases leaves nothing until it is cleared from a block", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        await addCountyFilter(page);
        // A block only offers to follow once something is chosen.
        await chooseCounty({ page, county: "Kern" });
        await getPageFilterBlock({ page, name: "beds" })
          .getByRole("button", { name: "Filter this too" })
          .click();
        await page.getByRole("button", { name: "county, Kern" }).click();
        await page.getByRole("option", { name: "Alpine", exact: true }).click();
        await chooseCounty({ page, county: "Kern" });
        const total = getPageFilterBlock({ page, name: "total" });
        await expect(total).toContainText("Nothing for Alpine.", {
          timeout: MEDIUM_WAIT,
        });
        await total.getByRole("button", { name: "Clear county" }).click();
        await expect(total.getByText(String(TOTAL))).toBeVisible({
          timeout: MEDIUM_WAIT,
        });
        await expect(
          page.getByRole("button", { name: "county, All" }),
        ).toBeVisible();
      },
    });
  });

  test("the keyboard alone chooses a county with the app in Arabic", async ({
    browser,
    baseURL,
    browserName,
    e2eWorkerDb,
  }) => {
    await withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      language: "ar",
      run: async (page) => {
        // WebKit moves to buttons with Option and Tab, as Safari does.
        const tabKey = browserName === "webkit" ? "Alt+Tab" : "Tab";
        await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
        await tabTo({
          control: page.getByRole("button", {
            name: "إضافة عامل تصفية للصفحة",
          }),
          tabKey,
        });
        await page.keyboard.press("Enter");
        await expect(
          page.getByRole("option", { name: /^county/ }).first(),
        ).toBeVisible();
        // Keys reach the list only once focus has moved into it.
        await expect(
          page.getByRole("combobox", { name: "البحث في الحقول" }),
        ).toBeFocused();
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("Enter");
        const search = page.getByRole("combobox", { name: /county/ });
        // The popover opens once the field's values are counted.
        await expect(search).toBeFocused({ timeout: MEDIUM_WAIT });
        await expect(page.getByRole("option", { name: "Kern" })).toBeVisible();
        await page.keyboard.type("Ker");
        await expect(page.getByRole("option")).toHaveCount(1);
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("Space");
        await page.keyboard.press("Escape");
        await expect(
          page.getByRole("button", { name: "county, Kern" }),
        ).toBeFocused();

        const total = getPageFilterBlock({ page, name: "total" });
        await expect(total.getByText(String(KERN_TOTAL))).toBeVisible({
          timeout: MEDIUM_WAIT,
        });
        await expectLastColumn({
          block: getPageFilterBlock({ page, name: "months" }),
          values: getMonthTotals("Kern"),
        });
        for (const name of ["beds", "doses", "map"] as const) {
          await expect(getPageFilterBlock({ page, name })).toContainText(
            ARABIC_SKIPS[name],
          );
        }
      },
    });
  });

  test("a choice is still there after a reload because readers start with it", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page, devPage) => {
        await addCountyFilter(page);
        await expect(
          page.getByText("Readers start with what you choose here."),
        ).toBeVisible();
        await chooseCounty({ page, county: "Kern" });
        const stored = await devPage.read();
        expect(stored.filters).toMatchObject([{ defaults: ["Kern"] }]);
        await page.reload();
        await expect(
          page.getByRole("button", { name: "county, Kern" }),
        ).toBeVisible({ timeout: MEDIUM_WAIT });
        await expect(
          getPageFilterBlock({ page, name: "total" }).getByText(
            String(KERN_TOTAL),
          ),
        ).toBeVisible({ timeout: MEDIUM_WAIT });
      },
    });
  });

  test("other data with a county follows after one click and one undo takes it back", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        const beds = getPageFilterBlock({ page, name: "beds" });
        const allBeds = BED_ROWS.map((row) => {
          return row.beds;
        });
        const unlinked =
          `The county in ${BEDS_FILE} isn't linked yet.` as const;
        await addCountyFilter(page);
        await chooseCounty({ page, county: "Kern" });
        await expect(beds).toContainText(unlinked);
        await expectLastColumn({ block: beds, values: allBeds });
        await beds.getByRole("button", { name: "Filter this too" }).click();
        await expectLastColumn({ block: beds, values: [50] });
        await expect(beds).not.toContainText(unlinked);
        await page.getByRole("button", { name: "Undo", exact: true }).click();
        await expect(beds).toContainText(unlinked, { timeout: MEDIUM_WAIT });
        await expectLastColumn({ block: beds, values: allBeds });
        await expect(
          page.getByRole("button", { name: "county, Kern" }),
        ).toBeVisible();
      },
    });
  });

  test("the clear button on a chip brings every county back", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        await addCountyFilter(page);
        await chooseCounty({ page, county: "Kern" });
        const total = getPageFilterBlock({ page, name: "total" });
        await expect(total.getByText(String(KERN_TOTAL))).toBeVisible({
          timeout: MEDIUM_WAIT,
        });
        // Pressed near its top and held, as a person may, so that the pressed
        // style is drawn before the release.
        await page
          .getByRole("button", { name: "Clear county" })
          .click({ position: { x: 8, y: 4 }, delay: 200 });
        await expect(
          page.getByRole("button", { name: "county, All" }),
        ).toBeFocused();
        await expect(total.getByText(String(TOTAL))).toBeVisible({
          timeout: MEDIUM_WAIT,
        });
      },
    });
  });
});
