/** What an author does with the County filter in the page filter specs. */
import { expect } from "../../fixtures/e2e.fixture";
import { MEDIUM_WAIT } from "../timeouts";
import type { Locator, Page } from "@playwright/test";

/** Adds a County filter on the cases, which opens its list of counties. */
export async function addCountyFilter(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Add page filter" }).click();
  // The cases are on the most blocks, so their fields are listed first.
  await page
    .getByRole("option", { name: /^county/i })
    .first()
    .click();
  // The popover opens once the field's values are counted, which reads data.
  // Keys reach it only once focus has moved into it.
  await expect(
    page.getByRole("combobox", { name: "Search county" }),
  ).toBeFocused({ timeout: MEDIUM_WAIT });
}

/** Chooses a county from the open list, which then closes. */
export async function chooseCounty({
  page,
  county,
}: {
  page: Page;
  county: string;
}): Promise<void> {
  await page.getByRole("option", { name: county, exact: true }).click();
  await page.keyboard.press("Escape");
}

/**
 * Which of a chip's two texts are cut, and how wide the chip and its value are.
 * An ellipsis is only painted, so the widths are what show a cut.
 */
export async function measureChip(chip: Locator): Promise<{
  isNameCut: boolean;
  isValueCut: boolean;
  chipWidth: number;
  valueWidth: number;
}> {
  return chip.evaluate((button) => {
    const isCut = (element: Element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const room = element.getBoundingClientRect().width;
      return range.getBoundingClientRect().width - room > 0.001;
    };
    const name = button.querySelector("[title]")!;
    const value = button.querySelector("[dir='auto']")!;
    return {
      isNameCut: isCut(name),
      isValueCut: isCut(value),
      chipWidth: button.getBoundingClientRect().width,
      valueWidth: value.getBoundingClientRect().width,
    };
  });
}

/** Turns the County filter just added into one that looks for some text. */
export async function searchCountyText({
  page,
  text,
}: {
  page: Page;
  text: string;
}): Promise<void> {
  await page.getByRole("button", { name: "Filter settings" }).click();
  await page.getByRole("radio", { name: "Text" }).check();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("textbox", { name: "Contains" }).fill(text);
  await page.keyboard.press("Escape");
}

/** Renames the filter of the chip, from its popover, which closes after. */
export async function renameFilter(
  options: Readonly<{ page: Page; chip: Locator; name: string }>,
): Promise<void> {
  const { page, chip, name } = options;
  await chip.click();
  await page.getByRole("button", { name: "Filter settings" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.keyboard.press("Escape");
}
