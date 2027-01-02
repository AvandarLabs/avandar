/**
 * How the filter bar and its popovers fit a page, at several window sizes and
 * with long names, over the same page as the page filter specs.
 */
import { expect, test } from "./fixtures/e2e.fixture";
import { getPageFilterBlock } from "./helpers/pageFilters/pageFilterBlocksHelpers";
import {
  addCountyFilter,
  chooseCounty,
  measureChip,
  renameFilter,
  searchCountyText,
} from "./helpers/pageFilters/pageFilterControlsHelpers";
import { setUpPageFilterSuite } from "./helpers/pageFilters/setUpPageFilterSuite";
import {
  PHONE_LONG_NAME,
  withPhoneFilters,
} from "./helpers/pageFilters/withPhoneFilters";
import { MEDIUM_WAIT } from "./helpers/timeouts";
import { choosePageView } from "./readerScenarioFixtures";

test.describe("page filter layout", () => {
  const { withPage } = setUpPageFilterSuite();

  test("the second filter list fits the phone frame", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await addCountyFilter(page);
        await page.keyboard.press("Escape");
        await page.getByRole("button", { name: "Add page filter" }).click();
        await page.getByRole("option", { name: /^date/i }).first().click();
        await page.keyboard.press("Escape");
        await choosePageView(page, "phone");
        const frame = page.getByRole("region", { name: "Phone view" });
        await frame.getByRole("button", { name: /^date, /i }).click();
        const list = page.getByRole("dialog", { name: "date", exact: true });
        await expect(list).toBeVisible();
        await expect(async () => {
          const frameBox = (await frame.boundingBox())!;
          const box = (await list.boundingBox())!;
          expect(Math.abs(box.width - 356)).toBeLessThanOrEqual(1);
          expect(Math.abs(box.x - frameBox.x - 17)).toBeLessThanOrEqual(1);
        }).toPass({ timeout: MEDIUM_WAIT });
      },
    });
  });

  test("a short saved phone page leaves room for filter values", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPhoneFilters({
      withPage,
      browser,
      baseURL,
      e2eWorkerDb,
      count: 2,
      emptyDefaults: true,
      numberOnly: true,
      shortPage: true,
      run: async (page) => {
        await page
          .getByRole("button", { name: `${PHONE_LONG_NAME}, All` })
          .tap();
        const list = page.getByRole("dialog", {
          name: PHONE_LONG_NAME,
          exact: true,
        });
        const values = ["Alameda", "Kern"].map((name) => {
          return list.getByRole("option", { name, exact: true });
        });
        for (const value of values) {
          await expect(value).toBeVisible({ timeout: MEDIUM_WAIT });
          await expect(value).toBeInViewport({ ratio: 0.99 });
        }
        await expect(async () => {
          const box = (await list.boundingBox())!;
          expect(Math.abs(box.width - 343)).toBeLessThanOrEqual(1);
          expect(Math.abs(box.x - 16)).toBeLessThanOrEqual(1);
          for (const value of values) {
            const valueBox = (await value.boundingBox())!;
            expect(valueBox.y).toBeGreaterThanOrEqual(box.y - 1);
            expect(valueBox.y + valueBox.height).toBeLessThanOrEqual(
              box.y + box.height + 1,
            );
          }
        }).toPass({ timeout: MEDIUM_WAIT });
      },
    });
  });

  test("the bar stays in reach and covers no block scrolled into view", async ({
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
        const bar = page.getByRole("group", { name: "Page filters" });
        for (const size of [
          { width: 1440, height: 700 },
          { width: 375, height: 700 },
        ]) {
          await page.setViewportSize(size);
          for (const name of ["shares", "doses", "map"] as const) {
            const block = getPageFilterBlock({ page, name });
            await expect(async () => {
              await block.evaluate((element) => {
                element.scrollIntoView();
              });
              const barBox = (await bar.boundingBox())!;
              const blockBox = (await block.boundingBox())!;
              expect(barBox.y).toBeGreaterThanOrEqual(0);
              expect(barBox.y + barBox.height).toBeLessThan(size.height);
              expect(blockBox.y).toBeGreaterThanOrEqual(
                barBox.y + barBox.height - 1,
              );
            }, `${name} at ${size.width}`).toPass({ timeout: MEDIUM_WAIT });
          }
        }
      },
    });
  });

  test("a choice too long for its chip is cut before the filter's name is", async ({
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
        const text = "a county name that is far too long for one chip";
        await searchCountyText({ page, text });
        const chip = page.getByRole("button", {
          name: `county, contains "${text}"`,
        });
        await expect(chip).toBeVisible();
        expect(await measureChip(chip)).toMatchObject({
          isNameCut: false,
          isValueCut: true,
        });
      },
    });
  });

  test("a filter's name is cut only when its chip has no room for it", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        const whole = { isNameCut: false, isValueCut: false };
        await addCountyFilter(page);
        await page.keyboard.press("Escape");
        let chip = page.getByRole("button", { name: "county, All" });
        expect(await measureChip(chip)).toMatchObject(whole);

        const long = "Reporting health jurisdiction";
        await renameFilter({ page, chip, name: long });
        chip = page.getByRole("button", { name: `${long}, All` });
        await expect(chip).toBeVisible();
        expect(await measureChip(chip)).toMatchObject(whole);

        const tooLong =
          "Reporting health jurisdiction of the person who was tested";
        await renameFilter({ page, chip, name: tooLong });
        await page.getByRole("button", { name: `${tooLong}, All` }).click();
        await searchCountyText({
          page,
          text: "a county name far too long to show",
        });
        chip = page.getByRole("button", {
          name: new RegExp(`^${tooLong}, contains`),
        });
        await expect(chip).toBeVisible();
        const measured = await measureChip(chip);
        expect(measured).toMatchObject({ isNameCut: true, isValueCut: true });
        expect(measured.chipWidth).toBeLessThanOrEqual(280);
        // Enough of the value is left to read its first letters.
        expect(measured.valueWidth).toBeGreaterThanOrEqual(24);
      },
    });
  });

  test("the bar is painted like the page it stays on top of", async ({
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
        await page.keyboard.press("Escape");
        const colors = await page
          .getByRole("group", { name: "Page filters" })
          .evaluate((bar) => {
            const getColor = (element: Element) => {
              return getComputedStyle(element).backgroundColor;
            };
            let behind = bar.parentElement!;
            while (getColor(behind) === "rgba(0, 0, 0, 0)") {
              behind = behind.parentElement!;
            }
            return { bar: getColor(bar), page: getColor(behind) };
          });
        expect(colors.bar).toBe(colors.page);
      },
    });
  });

  test("a long field name wraps inside its block on a narrow screen", async ({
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
        await page.getByRole("button", { name: "Filter settings" }).click();
        const name = "reporting_health_jurisdiction_of_the_person_tested";
        await page.getByRole("textbox", { name: "Name" }).fill(name);
        await page.getByRole("button", { name: "Back", exact: true }).click();
        await chooseCounty({ page, county: "Kern" });
        await page.setViewportSize({ width: 375, height: 700 });
        const block = getPageFilterBlock({ page, name: "doses" });
        for (const sentence of [
          `Not filtered by ${name}.`,
          `This data has no ${name}.`,
        ]) {
          await expect(async () => {
            const textBox = (await block.getByText(sentence).boundingBox())!;
            const blockBox = (await block.boundingBox())!;
            expect(textBox.x + textBox.width).toBeLessThanOrEqual(
              blockBox.x + blockBox.width + 1,
            );
          }, sentence).toPass({ timeout: MEDIUM_WAIT });
        }
      },
    });
  });

  test("the fields for one block's filter are all in reach in a short window", async ({
    browser,
    baseURL,
    e2eWorkerDb,
  }) => {
    await withPage({
      browser,
      baseURL,
      e2eWorkerDb,
      run: async (page) => {
        await page.setViewportSize({ width: 1440, height: 700 });
        // With motion, as most people have it: a popover that has moved into
        // place can hold on to what is inside it.
        await page.emulateMedia({ reducedMotion: "no-preference" });
        const doses = getPageFilterBlock({ page, name: "doses" });
        // Puts the button where neither side of it has room for the whole
        // list.
        await doses.evaluate((element) => {
          element.scrollIntoView({ block: "end" });
        });
        await doses.getByRole("button", { name: "Edit chart" }).click();
        await page.getByRole("button", { name: "Only for this block" }).click();
        const fields = page.getByRole("dialog", {
          name: "Filter this block by",
        });
        await expect(
          fields.getByRole("option", { name: /^clinic/ }),
        ).toBeVisible();
        // Counts what a box that scrolls around the list would cut off.
        await expect(fields).toBeInViewport({ ratio: 0.99 });
        const last = fields.getByRole("option", { name: /^detail_10/ });
        await last.scrollIntoViewIfNeeded();
        await expect(last).toBeInViewport({ ratio: 0.99 });
        await fields.getByRole("option", { name: /^clinic/ }).click();
        // The popover opens once the field's values are counted.
        await expect(
          page.getByRole("combobox", { name: "Search clinic" }),
        ).toBeFocused({ timeout: MEDIUM_WAIT });
      },
    });
  });
});
