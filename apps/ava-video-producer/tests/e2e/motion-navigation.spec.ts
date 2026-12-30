import { test, expect, type Locator, type Page } from "@playwright/test";
import { getFilteredMotionNames } from "../helpers/getFilteredMotionNames";
import { ShowcaseScreenshots } from "../helpers/ShowcaseScreenshots";

test("preview arrows follow filtered catalog order and keep the dialog open", async ({
  page,
}) => {
  await page.goto("/motion.html");
  const names = await getFilteredMotionNames({ page, query: "data" });
  const cards = page.getByRole("button", { name: /^Explore / });
  expect(names.length).toBeGreaterThan(2);
  await cards.first().click();
  const dialog = page.getByRole("dialog");
  const previous = dialog.getByRole("button", {
    name: "Previous motion",
    exact: true,
  });
  const nextMotionButton = dialog.getByRole("button", {
    name: "Next motion",
    exact: true,
  });
  await expect(previous).toBeDisabled();
  await nextMotionButton.click();
  await expect(dialog.getByRole("heading", { level: 2 })).toHaveText(names[1]);
  await expect(nextMotionButton).toBeFocused();
  await expect(dialog).toHaveCount(1);
  await previous.click();
  await expect(dialog.getByRole("heading", { level: 2 })).toHaveText(names[0]);
  await page.keyboard.press("Tab");
  await expect(nextMotionButton).toBeFocused();
  await dialog.getByRole("button", { name: "Close preview" }).click();
  await expect(cards.first()).toBeFocused();
  await cards.last().click();
  await expect(nextMotionButton).toBeDisabled();
  await previous.click();
  await expect(dialog.getByRole("heading", { level: 2 })).toHaveText(
    names.at(-2)!,
  );
});

test("content edits survive navigation and a single search result disables both arrows", async ({
  page,
}) => {
  await page.goto("/motion.html");
  const card = page.getByRole("button", {
    name: "Explore A choice has two sides",
    exact: true,
  });
  await card.click();
  const dialog = page.getByRole("dialog");
  const approach = dialog.getByRole("textbox", {
    name: "approach",
    exact: true,
  });
  await approach.fill("An edited approach");
  await dialog
    .getByRole("button", { name: "Next motion", exact: true })
    .click();
  await expect(page).not.toHaveURL(/#tradeoff-pivot$/);
  await dialog
    .getByRole("button", { name: "Previous motion", exact: true })
    .click();
  await expect(page).toHaveURL(/#tradeoff-pivot$/);
  await expect(approach).toHaveValue("An edited approach");
  await page.keyboard.press("Escape");
  await expect(card).toBeFocused();
  await page
    .getByRole("searchbox", { name: "Search motions" })
    .fill("tradeoff-pivot");
  await card.click();
  await expect(
    dialog.getByRole("button", { name: "Previous motion", exact: true }),
  ).toBeDisabled();
  await expect(
    dialog.getByRole("button", { name: "Next motion", exact: true }),
  ).toBeDisabled();
});

test("composition sections share the atlas and offer a fitted keyboard preview", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/motion.html");
  for (const section of ["Compositions", "Sample films"]) {
    await page.getByRole("link", { name: section, exact: true }).click();
    await expect(
      page.getByRole("link", { name: "Avandar Motion Atlas home" }),
    ).toBeVisible();
    const expand = page.getByRole("button", { name: /^Explore / }).first();
    await expand.click();
    const dialog = page.getByRole("dialog");
    await _returnToFirstCompositionPreview({ page, dialog });
    await expect(
      dialog.getByRole("button", { name: "Download MP4", exact: true }),
    ).toBeEnabled();
    await dialog
      .getByRole("checkbox", { name: "Motion blur", exact: true })
      .uncheck();
    await _assertPreviewFitsViewport(dialog);
    await expect(
      dialog.getByRole("button", { name: "Download MP4", exact: true }),
    ).toBeEnabled();
    await page.screenshot({
      path: ShowcaseScreenshots.getPathFromFilename({
        filename: `atlas-${section.replace(" ", "-")}.png`,
      }),
    });
    await page.keyboard.press("Escape");
    await expect(expand).toBeFocused();
  }
});

test("the former field grouping link opens the surviving focus study", async ({
  page,
}) => {
  const filmResponse = page.waitForResponse(/\/api\/films\/focus-handoff$/);
  await page.goto("/motion.html?film=field-grouping");
  await expect(
    page.getByRole("link", { name: "Compositions", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { level: 2 })).toHaveText(
    "Focus without a connector",
  );
  const filmUrl = await _getFilmApiUrl({ page, dialog });
  expect(new URL(filmUrl).pathname).toBe("/api/films/focus-handoff");
  expect((await filmResponse).ok()).toBe(true);
  await page.keyboard.press("Escape");
  const cards = page.getByRole("button", { name: /^Explore / });
  await expect(cards).toHaveCount(24);
  await expect(
    page.getByRole("button", {
      name: "Explore Product window entrances",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Explore Typography reveals",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("searchbox", { name: "Search compositions" })
    .fill("field group");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toHaveAccessibleName(
    "Explore Focus without a connector",
  );
});

test("legacy links and filtered composition navigation retain their selection", async ({
  page,
}) => {
  await page.goto("/compositions.html?film=qetl-composite");
  await expect(page).toHaveURL(/motion.html.*film=qetl-composite/);
  await expect(
    page.getByRole("link", { name: "Sample films", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  const dialog = page.getByRole("dialog");
  const filmUrl = await _getFilmApiUrl({ page, dialog });
  const currentTitle = await dialog
    .getByRole("heading", { level: 2 })
    .first()
    .textContent();
  await page.keyboard.press("Escape");
  await expect(page).not.toHaveURL(/film=/);
  await page
    .getByRole("searchbox", { name: "Search films" })
    .fill(currentTitle!);
  await _waitForFilmAfterAction({
    page,
    filmUrl,
    action: () => {
      return page
        .getByRole("button", { name: `Explore ${currentTitle}` })
        .click();
    },
  });
  await expect(page).toHaveURL(/film=qetl-composite/);
  await expect(
    dialog.getByRole("button", { name: "Previous preview" }),
  ).toBeDisabled();
  await expect(
    dialog.getByRole("button", { name: "Next preview" }),
  ).toBeDisabled();
  await _assertMobilePreviewFits({ page, dialog });
  await expect(
    dialog.getByRole("button", { name: "Download MP4", exact: true }),
  ).toBeEnabled();
  await page.screenshot({
    path: ShowcaseScreenshots.getPathFromFilename({
      filename: "atlas-mobile.png",
    }),
  });
});

test("every atlas section retains the shared paper background and ink text", async ({
  page,
}) => {
  await page.goto("/motion.html");
  const atlasTheme = await page.evaluate(() => {
    const theme = getComputedStyle(document.documentElement);
    return {
      background: theme.backgroundColor,
      color: theme.color,
      fontFamily: theme.fontFamily,
    };
  });
  for (const section of ["Compositions", "Sample films", "Motions"]) {
    await page.getByRole("link", { name: section, exact: true }).click();
    await expect(page.locator("body")).toHaveCSS(
      "background-color",
      atlasTheme.background,
    );
    await expect(page.locator("body")).toHaveCSS("color", atlasTheme.color);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCSS(
      "color",
      atlasTheme.color,
    );
    await expect(page.locator("body")).toHaveCSS(
      "font-family",
      atlasTheme.fontFamily,
    );
  }
});

test("helpers browse by category as live cards and open in the shared preview", async ({
  page,
}) => {
  await page.goto("/motion.html?section=helpers");
  const sidebar = page.getByRole("complementary", {
    name: "Helper categories",
  });
  const masks = sidebar.getByRole("button", { name: /^Masks and wipes/ });
  const count = Number(await masks.locator(".category-count").textContent());
  await masks.click();
  const cards = page.getByRole("button", { name: /^Explore / });
  await expect(cards).toHaveCount(count);
  await page.getByRole("button", { name: "Explore Erase mask" }).click();
  await expect(page).toHaveURL(/helper=erase-mask/);
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "Erase mask", level: 2 }).first(),
  ).toBeVisible();
  await expect(dialog.locator("iframe")).toHaveAttribute(
    "src",
    /id=helper-erase-mask/,
  );
  await page.keyboard.press("ArrowRight");
  await expect(page).not.toHaveURL(/helper=erase-mask/);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page).not.toHaveURL(/helper=/);
});

async function _assertPreviewFitsViewport(dialog: Locator): Promise<void> {
  const overflow = await dialog.evaluate((element) => {
    return {
      horizontal: element.scrollWidth > element.clientWidth,
      vertical: element.scrollHeight > element.clientHeight,
      controlsOutside: Array.from(
        element.querySelectorAll("button, input, select, iframe"),
      ).some((control) => {
        const bounds = control.getBoundingClientRect();
        return (
          bounds.left < 0 ||
          bounds.top < 0 ||
          bounds.right > innerWidth ||
          bounds.bottom > innerHeight
        );
      }),
    };
  });
  expect(overflow).toEqual({
    horizontal: false,
    vertical: false,
    controlsOutside: false,
  });
}

/** Gets the film API URL from the selected preview's guarded iframe source. */
async function _getFilmApiUrl({
  page,
  dialog,
}: Readonly<{ page: Page; dialog: Locator }>): Promise<string> {
  const source = await dialog.locator("iframe").getAttribute("src");
  if (!source) {
    throw new Error("The preview iframe has no source");
  }
  const iframeUrl = new URL(source, page.url());
  const filmId = iframeUrl.searchParams.get("id");
  if (
    !filmId ||
    iframeUrl.origin !== new URL(page.url()).origin ||
    iframeUrl.pathname !== "/live.html"
  ) {
    throw new Error("The preview iframe has no local film selection");
  }
  return new URL(`/api/films/${encodeURIComponent(filmId)}`, iframeUrl).href;
}

/** Waits for the film requested by an action, including cold narration work. */
async function _waitForFilmAfterAction({
  page,
  filmUrl,
  action,
}: Readonly<{
  page: Page;
  filmUrl: string;
  action: () => Promise<unknown>;
}>): Promise<void> {
  await Promise.all([
    page.waitForResponse((response) => {
      const request = response.request();
      return (
        response.url() === filmUrl &&
        request.method() === "GET" &&
        !request.frame().isDetached() &&
        request.frame().parentFrame() === page.mainFrame() &&
        response.ok()
      );
    }),
    action(),
  ]);
}

async function _returnToFirstCompositionPreview({
  page,
  dialog,
}: Readonly<{ page: Page; dialog: Locator }>): Promise<void> {
  const title = dialog.getByRole("heading", { level: 2 });
  const firstTitle = await title.textContent();
  if (!firstTitle) {
    throw new Error("The preview has no composition title");
  }
  const filmUrl = await _getFilmApiUrl({ page, dialog });
  await expect(
    dialog.getByRole("button", { name: "Previous preview" }),
  ).toBeDisabled();
  await page.keyboard.press("ArrowRight");
  await expect(title).not.toHaveText(firstTitle);
  await _waitForFilmAfterAction({
    page,
    filmUrl,
    action: () => {
      return page.keyboard.press("ArrowLeft");
    },
  });
  await expect(title).toHaveText(firstTitle);
}

async function _assertMobilePreviewFits({
  page,
  dialog,
}: Readonly<{ page: Page; dialog: Locator }>): Promise<void> {
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    dialog.getByRole("checkbox", { name: "Camera motion" }),
  ).toBeInViewport();
  // The dialog scrolls vertically at phone widths, like the Motions dialog.
  expect(
    await dialog.evaluate((element) => {
      return element.scrollWidth <= element.clientWidth;
    }),
  ).toBe(true);
}

for (const section of ["compositions", "films", "helpers"]) {
  for (const theme of ["classic", "warm", null]) {
    test(`theme intent through ${section} navigation with ${theme}`, async ({ page }) => {
      await page.addInitScript(() => {
        localStorage.setItem("video-theme-active:v1", "classic");
      });
      const discovery = await _holdWarmDiscovery(page);
      await page.goto(`/motion.html?section=${section}${theme ? "&theme=" + theme : ""}`);
      try {
        const cards = page.getByRole("button", { name: /^Explore / });
        await cards.first().click();
        expect(new URL(page.url()).searchParams.get("theme")).toBe(theme);
        const dialog = page.getByRole("dialog");
        if (section === "compositions") {
          const source = dialog.locator("a[href*='film=']").first();
          const target = new URL(await source.getAttribute("href") ?? "", page.url());
          expect([...target.searchParams.keys()].sort()).toEqual(theme ? ["film", "theme"] : ["film"]);
          expect(target.searchParams.get("theme")).toBe(theme);
        }
        await page.keyboard.press("ArrowRight");
        expect(new URL(page.url()).searchParams.get("theme")).toBe(theme);
        await page.keyboard.press("ArrowLeft");
        expect(new URL(page.url()).searchParams.get("theme")).toBe(theme);
        await page.keyboard.press("Escape");
        await page.getByRole("complementary").getByRole("button").nth(1).click();
        expect(new URL(page.url()).searchParams.get("theme")).toBe(theme);
        const suffix = theme ? "&theme=" + theme : "";
        const links = page.getByRole("navigation", { name: "Atlas sections" }).getByRole("link");
        for (const [index, destination] of ["motions", "compositions", "films", "helpers"].entries()) {
          await expect(links.nth(index)).toHaveAttribute("href", `motion.html?section=${destination}${suffix}`);
        }
        await expect(page.getByRole("link", { name: "Avandar Motion Atlas home" })).toHaveAttribute("href", "motion.html" + (theme ? "?theme=" + theme : ""));
        discovery.resolve();
        const copied = await links.first().getAttribute("href");
        await page.goto(new URL(copied!, page.url()).href);
        await page.getByRole("button", { name: "Explore Metric landing", exact: true }).click();
        await page.getByRole("tab", { name: "Design tokens" }).click();
        await expect(page.locator('dialog input[aria-label="Theme"]:visible')).toHaveValue(theme === "warm" ? "Warm" : theme === "classic" ? "Classic (legacy)" : "Avandar Daylight (built-in)");
      } finally {
        discovery.resolve();
      }
    });
  }
}

/** Delays the custom library until navigation or a deliberate pick completes. */
async function _holdWarmDiscovery(page: Page) {
  const discovery = Promise.withResolvers<void>();
  await page.route("**/api/themes/warm", (route) => route.fulfill({
    json: { document: { schemaVersion: 1, id: "warm", label: "Warm", extends: "classic" }, hash: "saved" },
  }));
  await page.route("**/api/themes", async (route) => {
    await discovery.promise;
    await route.fulfill({ json: [{ id: "warm", label: "Warm", builtIn: false }] });
  });
  return discovery;
}

async function _openMotionPicker(page: Page) {
  await page.getByRole("button", { name: "Explore Metric landing", exact: true }).click();
  await page.getByRole("tab", { name: "Design tokens" }).click();
  return page.locator('dialog input[aria-label="Theme"]:visible');
}

for (const [id, label] of [["avandar-night", "Avandar Night"], ["folio", "Paper"]]) {
  test(`theme intent while warm is pending, pick ${label} with Paper shown`, async ({ page }) => {
    await page.addInitScript(() => {
      if (!localStorage.length) localStorage.setItem("video-theme-active:v1", "folio");
    });
    const discovery = await _holdWarmDiscovery(page);
    try {
      await page.goto("/motion.html?theme=warm");
      const picker = await _openMotionPicker(page);
      await expect(picker).toHaveValue("Paper (built-in)");
      await picker.click();
      await page.getByRole("option", { name: label + " (built-in)", exact: true }).click();
      const helpers = page.getByRole("link", { name: "Helpers", exact: true });
      await expect(helpers).toHaveAttribute("href", `motion.html?section=helpers&theme=${id}`);
      await page.goto(new URL((await helpers.getAttribute("href"))!, page.url()).href);
      const listed = page.waitForResponse("**/api/themes");
      discovery.resolve();
      await listed;
      await page.getByRole("link", { name: "Motions", exact: true }).click();
      await expect(await _openMotionPicker(page)).toHaveValue(label + " (built-in)");
    } finally {
      discovery.resolve();
    }
  });
}

test("theme intent after picking Paper and pressing Motion Back", async ({ page }) => {
  await page.goto("/motion.html?theme=classic");
  const picker = await _openMotionPicker(page);
  await picker.click();
  await page.getByRole("option", { name: "Paper (built-in)", exact: true }).click();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/motion.html\?theme=folio$/);
  await expect(page.getByRole("link", { name: "Helpers", exact: true })).toHaveAttribute("href", "motion.html?section=helpers&theme=folio");
  await expect(await _openMotionPicker(page)).toHaveValue("Paper (built-in)");
});

test("theme intent discovers warm on the same open composition", async ({ page }) => {
  const discovery = await _holdWarmDiscovery(page);
  try {
    await page.goto("/motion.html?section=compositions&theme=warm");
    await page.getByRole("button", { name: "Explore Focus without a connector" }).click();
    await page.getByRole("tab", { name: "Design tokens" }).click();
    const picker = page.locator('dialog input[aria-label="Theme"]:visible');
    await expect(picker).toHaveValue("Avandar Daylight (built-in)");
    discovery.resolve();
    await expect(picker).toHaveValue("Warm");
  } finally {
    discovery.resolve();
  }
});

test("theme intent keeps a Classic scene card on its acknowledged Classic theme", async ({ page }) => {
  await page.goto("/motion.html?film=brand-lockup&theme=classic");
  const settings = page.getByRole("dialog").locator("[data-acknowledged-theme-hash]");
  await expect(settings).toHaveAttribute("data-acknowledged-theme-hash", /.+/);
  const classicHash = await settings.getAttribute("data-acknowledged-theme-hash");
  await page.goto("/motion.html?section=compositions&theme=classic");
  await page.getByRole("button", { name: /^Explore Brand lockup/ }).click();
  await expect(settings).toHaveAttribute("data-acknowledged-theme-hash", classicHash!);
  await expect(settings).toHaveAttribute("data-acknowledged-request-key", new RegExp(`^brand-lockup:r[0-9]+:${classicHash}:`));
  expect(new URL(page.url()).searchParams.get("theme")).toBe("classic");
  await page.keyboard.press("Escape");
  expect(new URL(page.url()).searchParams.get("theme")).toBe("classic");
});

for (const [query, section] of [
  ["section=helpers&film=shot-vocabulary", "Sample films"],
  ["section=films&helper=erase-mask", "Helpers"],
  ["section=missing&film=missing", "Motions"],
]) {
  test(`destination selectors resolve ${query} to ${section}`, async ({ page }) => {
    await page.goto("/motion.html?" + query + "&theme=classic");
    await expect(page.getByRole("link", { name: section, exact: true })).toHaveAttribute("aria-current", "page");
  });
}

for (const [id, label] of [["folio", "Paper (built-in)"], ["warm", "Warm"]]) {
  test(`bare motion remembers ${id} without adding theme to the URL`, async ({ page }) => {
    await page.addInitScript((choice) => localStorage.setItem("video-theme-active:v1", choice), id);
    const discovery = await _holdWarmDiscovery(page);
    discovery.resolve();
    await page.goto("/motion.html");
    await expect(await _openMotionPicker(page)).toHaveValue(label);
    expect(new URL(page.url()).searchParams.has("theme")).toBe(false);
  });
}
