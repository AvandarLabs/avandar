import { expect } from "./fixtures/e2e.fixture";
import { PHONE_LONG_NAME } from "./helpers/pageFilters/withPhoneFilters";
import type { Locator, Page } from "@playwright/test";

/** Checks the four-filter layout with Reset. */
export async function checkFourFiltersWithReset(page: Page): Promise<void> {
  const bar = page.getByRole("group", { name: "Page filters" });
  await bar.getByRole("button", { name: `Clear ${PHONE_LONG_NAME}` }).tap();
  const reset = bar.getByRole("button", { name: "Reset" });
  await expect(reset).toBeVisible();
  expect(await countPhoneFilterRows(bar)).toBeLessThanOrEqual(2);
}

/** Checks touch activation near the edge of Clear. */
export async function checkClearControlTouchTarget(page: Page): Promise<void> {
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
}

/** Checks that clearing preserves chip order and restores focus. */
export async function checkOrderAndFocusAfterClearing(
  page: Page,
): Promise<void> {
  const bar = page.getByRole("group", { name: "Page filters" });
  await bar.getByRole("button", { name: `Clear ${PHONE_LONG_NAME}` }).tap();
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
  const label = (await chip.getAttribute("aria-label"))!.replace(/, Kern$/, "");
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
}

/** Counts the visible rows of filter controls. */
export async function countPhoneFilterRows(bar: Locator): Promise<number> {
  return bar.evaluate((element) => {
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
    return centers.length;
  });
}

/** Checks switching while the previous filter's search has focus. */
export async function checkDirectFilterSwitch(page: Page): Promise<void> {
  const second = `County 2 ${"x".repeat(48)}`;
  await page.getByRole("button", { name: `${second}, All` }).tap();
  const list = page.getByRole("dialog", { name: second, exact: true });
  await list.getByRole("option", { name: "Kern", exact: true }).tap();
  await expect(
    list.getByRole("combobox", { name: `Search ${second}` }),
  ).toBeFocused();
  await page.getByRole("button", { name: `${PHONE_LONG_NAME}, All` }).tap();
  await expect(
    page.getByRole("dialog", { name: PHONE_LONG_NAME, exact: true }),
  ).toBeVisible();
}
