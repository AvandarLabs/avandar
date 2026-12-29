/*
 * A workspace owner combines three line lists in two column layouts into
 * one combined dataset with a crosswalk. Two Kings files share CaseNo,
 * GENDER, onset_dt, and zip; a Queens file names the same facts case_id,
 * sex, rash_onset, and zip_code, codes sex as M/F/U, and writes its dates
 * as text. The owner makes the Kings layout the reference, governs GENDER
 * with the dictionary's sex entry, translates the Queens codes with M/F/U,
 * sees the reference translate with 1/2/9 on its own, reads rash_onset as
 * a date, and creates the combined dataset. Its page shows
 * labels, a source_dataset column, the code-list tag, and the crosswalk
 * that combined it. The imported datasets are preconditions and the
 * dictionary is seeded before the first page load. Everything the test
 * creates is deleted afterwards.
 */
import { expect } from "./fixtures/e2e.fixture";
import {
  crosswalkTest as test,
  expectCombinedDatasetColumns,
  waitForCombinedCrosswalk,
} from "./helpers/crosswalkMapCombineHelpers";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import type { CrosswalkSourceDatasets } from "./helpers/crosswalkMapCombineHelpers";
import type { Locator, Page } from "@playwright/test";

const CROSSWALK_NAME = "Untitled crosswalk";
const COMBINED_NAME = "E2E measles, Kings and Queens";

function _escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The current step's sticky footer, where its actions live. */
function _footer(page: Page): Locator {
  return page.locator("[data-sticky-action-bar]");
}

function _mappingTable(page: Page): Locator {
  return page.getByRole("table").filter({
    has: page.getByRole("columnheader", {
      name: "Column of the combined dataset",
    }),
  });
}

/** The side pane's before-and-after example table. */
function _exampleTable(page: Page): Locator {
  return page.getByRole("table", { name: "Example" });
}

/**
 * Waits until step 2 has read the shown layout's values, so a late
 * `values_read` cannot refill the pane after the test edits it.
 */
async function _waitForLayoutValues(page: Page): Promise<void> {
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /^Reading the values of .+ on this device$/ }),
  ).toHaveCount(0, { timeout: LONG_WAIT });
}

/**
 * Picks `optionName` in the Select labelled `label` unless it already
 * shows it: choosing the shown option again would deselect it. An option's
 * name starts with its label and may go on with an example value, as the
 * pane's Column Select's options do.
 */
async function _chooseOption({
  page,
  label,
  optionName,
}: {
  page: Page;
  label: string;
  optionName: string;
}): Promise<void> {
  const select = page.getByRole("combobox", { name: label, exact: true });
  await expect(select).toBeVisible();
  if ((await select.inputValue()) === optionName) {
    return;
  }
  await select.click();
  await page
    .getByRole("option", {
      name: new RegExp(`^${_escapeRegExp(optionName)}(?!\\w)`),
    })
    .click();
  await expect(select).toHaveValue(optionName);
}

/** Selects the mapping table's row for one column of the combined dataset. */
async function _selectColumn({
  page,
  columnName,
}: {
  page: Page;
  columnName: string;
}): Promise<void> {
  const nameButton = _mappingTable(page).getByRole("button", {
    name: columnName,
    exact: true,
  });
  await nameButton.click();
  await expect(nameButton).toHaveAttribute("aria-current", "true");
}

/** Selects a layout in the stub by its first dataset's name, then reads it. */
async function _selectLayout({
  page,
  layoutName,
}: {
  page: Page;
  layoutName: string;
}): Promise<void> {
  const option = page
    .getByRole("listbox", { name: "Map each dataset" })
    .getByRole("option", { name: new RegExp(_escapeRegExp(layoutName)) });
  await option.click();
  await expect(option).toHaveAttribute("aria-selected", "true", {
    timeout: MEDIUM_WAIT,
  });
  await _waitForLayoutValues(page);
}

/** Opens New crosswalk and adds the three line lists. */
async function _addDatasets({
  page,
  sources,
}: {
  page: Page;
  sources: CrosswalkSourceDatasets;
}): Promise<void> {
  await page.getByRole("button", { name: "New crosswalk" }).click();
  await page.getByRole("button", { name: "Add datasets", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add datasets" });
  for (const source of [
    sources.kingsMarch,
    sources.kingsApril,
    sources.queens,
  ]) {
    await dialog.getByRole("checkbox", { name: `Pick ${source.name}` }).check();
  }
  await dialog.getByRole("button", { name: "Add 3 datasets" }).click();
  await expect(dialog).toBeHidden();
}

/** Makes the Kings layout the reference, then opens Map each dataset. */
async function _chooseReferenceAndMap({
  page,
  kingsLayoutName,
}: {
  page: Page;
  kingsLayoutName: string;
}): Promise<void> {
  await expect(page.getByText("+1 with the same layout")).toBeVisible();
  await _chooseOption({
    page,
    label: "Reference layout",
    optionName: kingsLayoutName,
  });
  await _footer(page)
    .getByRole("button", { name: "Next", exact: true })
    .click();
  await expect(page).toHaveURL(/\/crosswalks\/[0-9a-f-]{36}\?.*step=map/, {
    timeout: LONG_WAIT,
  });
  await expect(_mappingTable(page)).toBeVisible({ timeout: LONG_WAIT });
}

/** Governs GENDER with the sex entry and translates Queens' M/F/U codes. */
async function _translateQueensSex(page: Page): Promise<void> {
  await _selectColumn({ page, columnName: "GENDER" });
  await _chooseOption({ page, label: "Dictionary entry", optionName: "sex" });
  // The entry change empties the layouts read this session.
  await _waitForLayoutValues(page);
  await page.getByText("A column", { exact: true }).click();
  await expect(
    page.getByRole("radio", { name: "A column", exact: true }),
  ).toBeChecked();
  await _chooseOption({ page, label: "Column", optionName: "sex" });
  await _chooseOption({
    page,
    label: "Translate values with",
    optionName: "Sex (M/F/U)",
  });
  await expect(
    page.getByRole("radio", { name: "Source values", exact: true }),
  ).toBeChecked();
  await expect(_exampleTable(page)).toContainText("Male", {
    timeout: MEDIUM_WAIT,
  });
}

/** The reference layout picks the primary list for GENDER when it is read. */
async function _expectReferenceTranslates({
  page,
  kingsLayoutName,
}: {
  page: Page;
  kingsLayoutName: string;
}): Promise<void> {
  await _selectLayout({ page, layoutName: kingsLayoutName });
  await _selectColumn({ page, columnName: "GENDER" });
  await expect(
    page.getByRole("combobox", { name: "Translate values with", exact: true }),
  ).toHaveValue("Sex (1/2/9)", { timeout: MEDIUM_WAIT });
}

/** Fills onset_dt from Queens' text dates, read as month/day/year. */
async function _readQueensOnsetAsDate(page: Page): Promise<void> {
  await _selectColumn({ page, columnName: "onset_dt" });
  await page.getByText("A column", { exact: true }).click();
  await expect(
    page.getByRole("radio", { name: "A column", exact: true }),
  ).toBeChecked();
  await _chooseOption({ page, label: "Column", optionName: "rash_onset" });
  await _chooseOption({
    page,
    label: "Change the values",
    optionName: "Read as a date",
  });
  // The format detected from the values fills in, so the dates convert.
  await expect(
    page.getByRole("combobox", { name: "Date format", exact: true }),
  ).toHaveValue("MM/DD/YYYY");
  await expect(
    _exampleTable(page)
      .getByRole("cell", { name: /^2026-03-\d{2}$/ })
      .first(),
  ).toBeVisible({ timeout: MEDIUM_WAIT });
}

/** Confirms Queens, names the combined dataset, and creates it. */
async function _createCombinedDataset(page: Page): Promise<void> {
  await _footer(page).getByRole("button", { name: "Confirm and next" }).click();
  await expect(page).toHaveURL(/step=combine/, { timeout: MEDIUM_WAIT });
  const nameInput = page.getByRole("textbox", { name: "Name", exact: true });
  await nameInput.fill(COMBINED_NAME);
  await expect(nameInput).toHaveValue(COMBINED_NAME);
  await expect(page.getByText("18 rows from 3 datasets")).toBeVisible({
    timeout: LONG_WAIT,
  });
  await _footer(page)
    .getByRole("button", { name: "Create combined dataset" })
    .click();
}

/** The combined dataset's page: labels, source column, tag, and rail. */
async function _expectCombinedDatasetPage(page: Page): Promise<void> {
  await expect(
    page.getByRole("columnheader", { name: "source_dataset", exact: true }),
  ).toBeVisible({ timeout: LONG_WAIT });
  await expect(
    page.getByRole("gridcell", { name: "Male", exact: true }).first(),
  ).toBeVisible({ timeout: LONG_WAIT });
  await expect(
    page.getByRole("gridcell", { name: "Female", exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Code list for GENDER" }),
  ).toBeVisible();
  await expect(
    page.getByRole("definition").filter({ hasText: CROSSWALK_NAME }),
  ).toBeVisible();
}

test.describe("combining datasets with a crosswalk", () => {
  test("a combined dataset stacks both layouts with every code read as the primary list's label", async ({
    page,
    crosswalkSources,
  }) => {
    const sources = await crosswalkSources.signInAndImport();
    const [kingsLayoutName] = [
      sources.kingsMarch.name,
      sources.kingsApril.name,
    ].sort((nameA, nameB) => {
      return nameA.localeCompare(nameB);
    });

    await _addDatasets({ page, sources: sources });
    await _chooseReferenceAndMap({ page, kingsLayoutName: kingsLayoutName! });
    // Step 2 may open on either layout; map Queens first.
    await _selectLayout({ page, layoutName: sources.queens.name });
    await _translateQueensSex(page);
    await _expectReferenceTranslates({
      page,
      kingsLayoutName: kingsLayoutName!,
    });
    await _selectLayout({ page, layoutName: sources.queens.name });
    await _readQueensOnsetAsDate(page);
    await _createCombinedDataset(page);

    const combined = await waitForCombinedCrosswalk(crosswalkSources);
    await expect(page).toHaveURL(new RegExp(combined.outputDatasetId), {
      timeout: LONG_WAIT,
    });
    await _expectCombinedDatasetPage(page);
    // Both sex lists were embedded: 1/2/9 for Kings and as the primary list
    // Queens' M/F/U codes are reconciled to, and M/F/U itself.
    expect(combined.compiledCodeListCount).toBe(2);
    await expectCombinedDatasetColumns({
      admin: crosswalkSources.admin,
      datasetId: combined.outputDatasetId,
    });
  });
});
