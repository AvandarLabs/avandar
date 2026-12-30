import { expect, test } from "../fixtures/e2e.fixture";
import { readDraft } from "./dataPageHelpers";
import { parseDataPageIdFromEditorUrl } from "./parseDataPageIdFromEditorUrl";
import { deleteDataPagesByIds } from "./seedDataPage";
import { signInToDataPageWorkspace } from "./signInToDataPageWorkspace";
import { createSupabaseAdminClient } from "./supabaseAdminClient";
import { LONG_WAIT } from "./timeouts";
import type { E2EWorkerDb } from "../fixtures/e2e.fixture";
import type { Browser, BrowserContext, Locator, Page } from "@playwright/test";

type Admin = ReturnType<typeof createSupabaseAdminClient>;
type Locale = {
  code: string;
  direction: string;
  content: string;
  copy: string;
};

const locales: Record<string, Locale | undefined> = {
  "Spanish locale": {
    code: "es",
    direction: "ltr",
    content: "Contenido de la página",
    copy: "Conservar la mía como copia",
  },
  "Arabic locale": {
    code: "ar",
    direction: "rtl",
    content: "محتوى الصفحة",
    copy: "الاحتفاظ بإصداري كنسخة",
  },
};
const choices = [
  "copy",
  "show theirs",
  "keyboard",
  "Spanish locale",
  "Arabic locale",
] as const;
type Choice = (typeof choices)[number];

async function _openOriginal(
  options: Readonly<{ page: Page; e2eWorkerDb: E2EWorkerDb }>,
): Promise<string> {
  const {
    page,
    e2eWorkerDb: { workspaceSlug, primaryUser },
  } = options;
  await signInToDataPageWorkspace({
    page,
    options: { ...primaryUser, workspaceSlug },
  });
  await page.getByRole("link", { name: "Dashboards" }).click();
  await page
    .getByRole("button", { name: "Create a dashboard" })
    .first()
    .click();
  await expect(page.getByLabel("Page content")).toBeVisible({
    timeout: LONG_WAIT,
  });
  const original = parseDataPageIdFromEditorUrl(page.url());
  if (!original) {
    throw new Error("No page id in editor URL");
  }
  return original;
}

async function _prepareConflict(
  options: Readonly<{
    page: Page;
    other: BrowserContext;
    admin: Admin;
    original: string;
  }>,
): Promise<{ second: Page; band: Locator }> {
  const { page, other, admin, original } = options;
  const second = await other.newPage();
  await second.goto(page.url());
  await expect(second.getByLabel("Page content")).toBeVisible({
    timeout: LONG_WAIT,
  });
  await page.getByLabel("Page content").click();
  await page.keyboard.type("First version");
  await expect
    .poll(
      async () => {
        return JSON.stringify(await readDraft({ admin, dataPageId: original }));
      },
      { timeout: LONG_WAIT },
    )
    .toContain("First version");
  await second.getByLabel("Page content").click();
  await second.keyboard.type("Second version");
  const band = second.getByRole("alert");
  await expect(band).toBeVisible({ timeout: LONG_WAIT });
  await expect(second.getByLabel("Page content")).toContainText(
    "Second version",
  );
  return { second, band };
}

async function _showTheirsThenCopy(
  options: Readonly<{ second: Page; band: Locator }>,
): Promise<void> {
  const { second, band } = options;
  await band.getByRole("button", { name: "Show their version" }).click();
  await expect(second.getByLabel("Page content")).toContainText(
    "First version",
  );
  await expect(
    second.getByText("This is the newer version. Yours is still here."),
  ).toBeVisible();
  await second.getByRole("link", { name: "Dashboards" }).click();
  await second
    .getByRole("dialog")
    .getByRole("button", { name: "Stay" })
    .click();
  await second.getByRole("button", { name: "Keep mine as a copy" }).click();
}

async function _copyWithKeyboard(
  options: Readonly<{ second: Page; band: Locator; browserName: string }>,
): Promise<void> {
  const { second, band, browserName } = options;
  await expect(band).toBeFocused();
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  await second.keyboard.press(tab);
  await expect(
    band.getByRole("button", { name: "Show their version" }),
  ).toBeFocused();
  await second.keyboard.press(tab);
  await expect(
    band.getByRole("button", { name: "Keep mine as a copy" }),
  ).toBeFocused();
  await second.keyboard.press("Enter");
}

type LanguageChangeOptions = {
  second: Page;
  band: Locator;
  other: BrowserContext;
  workspaceSlug: string;
  locale: Locale;
};

async function _copyAfterLanguageChange(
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

type StoredCopyOptions = {
  second: Page;
  originalUrl: string;
  original: string;
  admin: Admin;
  ids: string[];
};

async function _expectStoredCopy(
  options: Readonly<StoredCopyOptions>,
): Promise<string> {
  const { second, originalUrl, original, admin, ids } = options;
  await expect(second).not.toHaveURL(originalUrl, { timeout: LONG_WAIT });
  const copy = parseDataPageIdFromEditorUrl(second.url());
  if (!copy) {
    throw new Error("No copy id in editor URL");
  }
  ids.push(copy);
  expect(
    JSON.stringify(await readDraft({ admin, dataPageId: original })),
  ).toContain("First version");
  expect(
    JSON.stringify(await readDraft({ admin, dataPageId: copy })),
  ).toContain("Second version");
  return copy;
}

async function _expectTranslatedCopy(
  options: Readonly<{ second: Page; locale: Locale }>,
): Promise<void> {
  const { second, locale } = options;
  await expect(second.getByLabel(locale.content)).toContainText(
    "Second version",
  );
  await second.reload();
  await expect(second.getByLabel(locale.content)).toContainText(
    "Second version",
  );
}

async function _expectKeyboardCopy(
  options: Readonly<{ second: Page; admin: Admin; copy: string }>,
): Promise<void> {
  const { second, admin, copy } = options;
  await expect(second.getByLabel("Page title")).toBeFocused();
  await second.keyboard.press("Enter");
  await expect(second.getByLabel("Page content")).toBeFocused();
  await second.keyboard.type("typed in copy ");
  await expect(second.getByLabel("Page content")).toContainText(
    "typed in copy",
  );
  await expect
    .poll(
      async () => {
        return JSON.stringify(await readDraft({ admin, dataPageId: copy }));
      },
      { timeout: LONG_WAIT },
    )
    .toContain("typed in copy");
}

type ConflictActionOptions = {
  choice: Choice;
  second: Page;
  band: Locator;
  browserName: string;
  other: BrowserContext;
  workspaceSlug: string;
  locale: Locale | undefined;
};

async function _chooseConflictAction(
  options: Readonly<ConflictActionOptions>,
): Promise<void> {
  const { choice, second, band, browserName, other, workspaceSlug, locale } =
    options;
  if (choice === "show theirs") {
    await _showTheirsThenCopy({ second, band });
  } else if (choice === "keyboard") {
    await _copyWithKeyboard({ second, band, browserName });
  } else if (locale) {
    await _copyAfterLanguageChange({
      second,
      band,
      other,
      workspaceSlug: workspaceSlug,
      locale,
    });
  } else {
    await band.getByRole("button", { name: "Keep mine as a copy" }).click();
  }
}

type ConflictCopyVerificationOptions = StoredCopyOptions & {
  locale: Locale | undefined;
  choice: Choice;
};

async function _verifyConflictCopy(
  options: Readonly<ConflictCopyVerificationOptions>,
): Promise<void> {
  const { second, originalUrl, original, admin, ids, locale, choice } = options;
  const copy = await _expectStoredCopy({
    second,
    originalUrl,
    original,
    admin,
    ids,
  });
  if (locale) {
    await _expectTranslatedCopy({ second, locale });
  }
  if (choice === "keyboard") {
    await _expectKeyboardCopy({ second, admin, copy });
  }
}

type ConflictScenarioOptions = {
  page: Page;
  context: BrowserContext;
  browser: Browser;
  browserName: string;
  e2eWorkerDb: E2EWorkerDb;
  choice: Choice;
};

async function _openCompetingContext(
  options: Readonly<{
    browser: Browser;
    context: BrowserContext;
    page: Page;
  }>,
): Promise<BrowserContext> {
  const { browser, context, page } = options;
  return browser.newContext({
    baseURL: new URL(page.url()).origin,
    storageState: await context.storageState(),
  });
}

async function _exerciseConflict(
  options: Readonly<ConflictScenarioOptions>,
): Promise<void> {
  const { page, context, browser, browserName, e2eWorkerDb, choice } = options;
  const admin = createSupabaseAdminClient();
  const ids: string[] = [];
  try {
    const original = await _openOriginal({ page, e2eWorkerDb });
    ids.push(original);
    const other = await _openCompetingContext({ browser, context, page });
    try {
      const { second, band } = await _prepareConflict({
        page,
        other,
        admin,
        original,
      });
      const locale = locales[choice];
      await _chooseConflictAction({
        choice,
        second,
        band,
        browserName,
        other,
        workspaceSlug: e2eWorkerDb.workspaceSlug,
        locale,
      });
      await _verifyConflictCopy({
        second,
        originalUrl: page.url(),
        original,
        admin,
        ids,
        locale,
        choice,
      });
    } finally {
      await other.close();
    }
  } finally {
    await deleteDataPagesByIds({ admin, dataPageIds: ids });
  }
}

/** Registers all five conflict choices under the data-page-saving spec. */
export function registerDataPageConflictScenarios(): void {
  choices.forEach((choice) => {
    test(`a conflicting edit survives the ${choice} flow`, async ({
      page,
      context,
      browser,
      browserName,
      e2eWorkerDb,
    }) => {
      await _exerciseConflict({
        page,
        context,
        browser,
        browserName,
        e2eWorkerDb,
        choice,
      });
    });
  });
}

async function _chooseSignOut(page: Page): Promise<void> {
  await page.locator('nav button[aria-haspopup="menu"]').first().click();
  await page.getByRole("menuitem", { name: "Sign Out", exact: true }).click();
}

/** Registers sign-out coverage using the workspace menu and a real conflict. */
export function registerDataPageSignOutScenario(): void {
  test("Sign Out asks before dropping a held dashboard version", async ({
    page,
    context,
    browser,
    e2eWorkerDb,
  }) => {
    const admin = createSupabaseAdminClient();
    const original = await _openOriginal({ page, e2eWorkerDb });
    try {
      const other = await _openCompetingContext({ browser, context, page });
      try {
        const { second } = await _prepareConflict({ page, other, admin, original });
        await _chooseSignOut(second);
        const dialog = second.getByRole("dialog", { name: "Keep your version?" });
        await expect(dialog).toBeVisible();
        await dialog.getByRole("button", { name: "Stay" }).click();
        await expect(second.getByLabel("Page content")).toContainText("Second version");
        await _chooseSignOut(second);
        await dialog.getByRole("button", { name: "Delete my version" }).click();
        await expect(second).toHaveURL(/\/signin/);
      } finally {
        await other.close();
      }
    } finally {
      await deleteDataPagesByIds({ admin, dataPageIds: [original] });
    }
  });
}
