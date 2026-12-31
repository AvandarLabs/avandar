import { expect } from "@playwright/test";
import { tabTo } from "./helpers/tabTo";
import { MEDIUM_WAIT } from "./helpers/timeouts";
import type { Locator, Page } from "@playwright/test";

async function _chooseChartWithPointer(page: Page): Promise<void> {
  await expect(page.getByRole("region", { name: "Total cases" })).toContainText(
    "15 cases",
  );
  const editor = page.getByLabel("Page content");
  await editor.locator(":scope > p").first().click();
  await page.keyboard.type("/");
  await page.getByRole("option", { name: "Chart", exact: true }).click();
  await page.getByRole("combobox", { name: "From" }).click();
  await page.getByRole("option", { name: /gadget.cases/i }).click();
  await page.getByRole("button", { name: "cases by month" }).click();
  await page.getByRole("button", { name: "Edit chart" }).click();
  await page.getByRole("combobox", { name: "By", exact: true }).click();
  await page.getByRole("option", { name: "county", exact: true }).click();
  await editor.locator(":scope > p").last().click();
  const mouseChart = page.getByRole("region", { name: /cases by county/i });
  await expect(
    mouseChart.getByRole("img", { name: "Alameda, cases: 5" }),
  ).toBeVisible();
  await expect(
    mouseChart.getByRole("img", { name: "Orange, cases: 10" }),
  ).toBeVisible();
}

async function _chooseChartWithKeyboard({
  page,
  browserName,
}: {
  page: Page;
  browserName: string;
}): Promise<void> {
  await page.keyboard.type("/chart");
  await page.keyboard.press("Enter");
  const from = page.getByRole("combobox", { name: "From" });
  await expect(from).toBeVisible();
  // macOS WebKit uses Option+Tab to include buttons in keyboard navigation.
  const tabKey =
    process.platform === "darwin" && browserName === "webkit"
      ? "Alt+Tab"
      : "Tab";
  await tabTo({ control: from, tabKey });
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  const suggestion = page.getByRole("button", { name: "cases by month" });
  await expect(suggestion).toBeVisible({ timeout: MEDIUM_WAIT });
  await tabTo({ control: suggestion, tabKey });
  await page.keyboard.press("Enter");
  const monthlyChart = page.getByRole("region", { name: /cases by month/i });
  await tabTo({
    control: monthlyChart.getByRole("button", { name: "Edit chart" }),
    tabKey,
  });
  await page.keyboard.press("Enter");
  const by = page.getByRole("combobox", { name: "By", exact: true });
  await expect(by).toBeVisible();
  await tabTo({ control: by, tabKey });
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(by).toHaveValue("county");
  await page.keyboard.press("Escape");
}

/** Exercises both input methods and verifies the configured chart values. */
export async function exerciseGadgetChartSetup({
  page,
  browserName,
}: {
  page: Page;
  browserName: string;
}): Promise<void> {
  await _chooseChartWithPointer(page);
  await _chooseChartWithKeyboard({ page, browserName });
  const chart = page.getByRole("region", { name: /cases by county/i }).last();
  await expect(
    page.getByRole("region", { name: /cases by county/i }),
  ).toHaveCount(2);
  await expect(chart).toBeVisible();
  await expect(chart.locator(".recharts-bar-rectangle path")).toHaveCount(2, {
    timeout: MEDIUM_WAIT,
  });
  await expect(
    chart.getByRole("img", { name: "Alameda, cases: 5" }),
  ).toBeVisible();
  await expect(
    chart.getByRole("img", { name: "Orange, cases: 10" }),
  ).toBeVisible();
}
