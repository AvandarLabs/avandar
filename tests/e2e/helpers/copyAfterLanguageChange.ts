import { expect } from "../fixtures/e2e.fixture";
import type { BrowserContext, Locator, Page } from "@playwright/test";

/** Language and translated editor labels used by the copy scenario. */
export type Locale = {
  code: string;
  direction: string;
  content: string;
  copy: string;
};

type LanguageChangeOptions = {
  second: Page;
  band: Locator;
  other: BrowserContext;
  workspaceSlug: string;
  locale: Locale;
};

/** Changes the locale in a second tab before copying from the editor. */
export async function copyAfterLanguageChange(
  options: Readonly<LanguageChangeOptions>,
): Promise<void> {
  const { second, band, other, workspaceSlug, locale } = options;
  await band.getByRole("button", { name: "Show their version" }).click();
  await expect(second.getByLabel("Page content")).toContainText(
    "First version",
  );
  // This tab shares localStorage with the editor. Choosing a language
  // sends the browser's native storage event to the still-open page.
  const settings = await other.newPage();
  await settings.goto(`/${workspaceSlug}/settings/language`);
  const language = settings.getByRole("radio", {
    name: locale.code === "es" ? /Spanish/ : /Arabic/,
  });
  await language.check();
  await expect(language).toBeChecked();
  await expect(second.locator("html")).toHaveAttribute("lang", locale.code);
  await expect(second.locator("html")).toHaveAttribute("dir", locale.direction);
  await expect(second.getByLabel(locale.content)).toContainText(
    "First version",
  );
  await expect(second.getByLabel(locale.content)).toHaveCSS(
    "direction",
    locale.direction,
  );
  const keepCopy = second.getByRole("button", { name: locale.copy });
  await expect(keepCopy).toBeVisible();
  await keepCopy.click();
}
