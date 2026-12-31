import { expect, test, type Page } from "@playwright/test";

type SectionTheme = {
  section: string;
  theme: string | undefined;
};

async function _assertSectionSource({
  page,
  section,
  theme,
}: SectionTheme & { page: Page }): Promise<void> {
  const dialog = page.getByRole("dialog");
  if (section === "compositions") {
    const source = dialog.locator("a[href*='film=']").first();
    const target = new URL(
      (await source.getAttribute("href")) ?? "",
      page.url(),
    );
    expect([...target.searchParams.keys()].sort()).toEqual(
      theme ? ["film", "theme"] : ["film"],
    );
    expect(target.searchParams.get("theme") ?? undefined).toBe(theme);
  }
}

async function _assertSectionLinks({
  page,
  theme,
}: {
  page: Page;
  theme: string | undefined;
}) {
  const suffix = theme ? `&theme=${theme}` : "";
  const links = page
    .getByRole("navigation", { name: "Atlas sections" })
    .getByRole("link");
  for (const [index, destination] of [
    "motions",
    "compositions",
    "films",
    "helpers",
  ].entries()) {
    await expect(links.nth(index)).toHaveAttribute(
      "href",
      `motion.html?section=${destination}${suffix}`,
    );
  }
  await expect(
    page.getByRole("link", { name: "Avandar Motion Atlas home" }),
  ).toHaveAttribute("href", `motion.html${theme ? `?theme=${theme}` : ""}`);
  return links;
}

function _assertSectionUrlTheme({
  page,
  theme,
}: Readonly<{ page: Page; theme: SectionTheme["theme"] }>): void {
  expect(new URL(page.url()).searchParams.get("theme") ?? undefined).toBe(
    theme,
  );
}

function _registerSectionTheme({ section, theme }: SectionTheme): void {
  test(`theme intent preserves ${theme ?? "a bare theme URL"} through ${section} navigation and links`, async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem("video-theme-active:v1", "classic");
    });
    const discovery = await _holdWarmDiscovery(page);
    await page.goto(
      `/motion.html?section=${section}${theme ? `&theme=${theme}` : ""}`,
    );
    try {
      const cards = page.getByRole("button", { name: /^Explore / });
      await cards.first().click();
      _assertSectionUrlTheme({ page, theme });
      await _assertSectionSource({ page, section, theme });
      await page.keyboard.press("ArrowRight");
      _assertSectionUrlTheme({ page, theme });
      await page.keyboard.press("ArrowLeft");
      _assertSectionUrlTheme({ page, theme });
      await page.keyboard.press("Escape");
      await page.getByRole("complementary").getByRole("button").nth(1).click();
      _assertSectionUrlTheme({ page, theme });
      const links = await _assertSectionLinks({ page, theme });
      discovery.resolve();
      const copied = await links.first().getAttribute("href");
      await page.goto(new URL(copied!, page.url()).href);
      const picker = await _openMotionPicker(page);
      await expect(picker).toHaveValue(
        theme === "warm"
          ? "Warm"
          : theme === "classic"
            ? "Classic (legacy)"
            : "Avandar Daylight (built-in)",
      );
    } finally {
      discovery.resolve();
    }
  });
}

/** Delays custom theme discovery until the test releases it. */
async function _holdWarmDiscovery(page: Page) {
  const discovery = Promise.withResolvers<void>();
  await page.route("**/api/themes/warm", (route) => {
    return route.fulfill({
      json: {
        document: {
          schemaVersion: 1,
          id: "warm",
          label: "Warm",
          extends: "classic",
        },
        hash: "saved",
      },
    });
  });
  await page.route("**/api/themes", async (route) => {
    await discovery.promise;
    await route.fulfill({
      json: [{ id: "warm", label: "Warm", builtIn: false }],
    });
  });
  return discovery;
}

async function _openMotionPicker(page: Page) {
  await page
    .getByRole("button", { name: "Explore Metric landing", exact: true })
    .click();
  await page.getByRole("tab", { name: "Design tokens" }).click();
  return page.locator('dialog input[aria-label="Theme"]:visible');
}

function _registerPendingPick({
  id,
  label,
}: {
  id: string;
  label: string;
}): void {
  test(`theme intent keeps ${label} selected after navigation and delayed Warm discovery`, async ({
    page,
  }) => {
    await page.addInitScript(() => {
      if (!localStorage.length) {
        localStorage.setItem("video-theme-active:v1", "folio");
      }
    });
    const discovery = await _holdWarmDiscovery(page);
    try {
      await page.goto("/motion.html?theme=warm");
      const picker = await _openMotionPicker(page);
      await expect(picker).toHaveValue("Paper (built-in)");
      await picker.click();
      await page
        .getByRole("option", { name: `${label} (built-in)`, exact: true })
        .click();
      const helpers = page.getByRole("link", { name: "Helpers", exact: true });
      await expect(helpers).toHaveAttribute(
        "href",
        `motion.html?section=helpers&theme=${id}`,
      );
      await page.goto(
        new URL((await helpers.getAttribute("href"))!, page.url()).href,
      );
      const listed = page.waitForResponse("**/api/themes");
      discovery.resolve();
      await listed;
      await page.getByRole("link", { name: "Motions", exact: true }).click();
      await expect(await _openMotionPicker(page)).toHaveValue(
        `${label} (built-in)`,
      );
    } finally {
      discovery.resolve();
    }
  });
}

function _registerBack(): void {
  test("theme intent keeps Paper in the URL, links and picker after Motion Back", async ({
    page,
  }) => {
    await page.goto("/motion.html?theme=classic");
    const picker = await _openMotionPicker(page);
    await picker.click();
    await page
      .getByRole("option", { name: "Paper (built-in)", exact: true })
      .click();
    await page.goBack();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page).toHaveURL(/motion.html\?theme=folio$/);
    await expect(
      page.getByRole("link", { name: "Helpers", exact: true }),
    ).toHaveAttribute("href", "motion.html?section=helpers&theme=folio");
    await expect(await _openMotionPicker(page)).toHaveValue("Paper (built-in)");
  });
}

function _registerDiscovery(): void {
  test("theme intent discovers warm on the same open composition", async ({
    page,
  }) => {
    const discovery = await _holdWarmDiscovery(page);
    try {
      await page.goto("/motion.html?section=compositions&theme=warm");
      await page
        .getByRole("button", { name: "Explore Focus without a connector" })
        .click();
      await page.getByRole("tab", { name: "Design tokens" }).click();
      const picker = page.locator('dialog input[aria-label="Theme"]:visible');
      await expect(picker).toHaveValue("Avandar Daylight (built-in)");
      discovery.resolve();
      await expect(picker).toHaveValue("Warm");
    } finally {
      discovery.resolve();
    }
  });
}

function _registerAcknowledgement(): void {
  test("theme intent keeps a Classic scene card on its acknowledged Classic theme", async ({
    page,
  }) => {
    await page.goto("/motion.html?film=brand-lockup&theme=classic");
    const settings = page
      .getByRole("dialog")
      .locator("[data-acknowledged-theme-hash]");
    await expect(settings).toHaveAttribute(
      "data-acknowledged-theme-hash",
      /.+/,
    );
    const classicHash = await settings.getAttribute(
      "data-acknowledged-theme-hash",
    );
    await page.goto("/motion.html?section=compositions&theme=classic");
    await page.getByRole("button", { name: /^Explore Brand lockup/ }).click();
    await expect(settings).toHaveAttribute(
      "data-acknowledged-theme-hash",
      classicHash!,
    );
    await expect(settings).toHaveAttribute(
      "data-acknowledged-request-key",
      new RegExp(`^brand-lockup:r[0-9]+:${classicHash}:`),
    );
    expect(new URL(page.url()).searchParams.get("theme")).toBe("classic");
    await page.keyboard.press("Escape");
    expect(new URL(page.url()).searchParams.get("theme")).toBe("classic");
  });
}

function _registerDestination({
  query,
  section,
}: {
  query: string;
  section: string;
}): void {
  test(`destination selectors resolve ${query} to ${section}`, async ({
    page,
  }) => {
    await page.goto(`/motion.html?${query}&theme=classic`);
    await expect(
      page.getByRole("link", { name: section, exact: true }),
    ).toHaveAttribute("aria-current", "page");
  });
}

function _registerRememberedTheme({
  id,
  label,
}: {
  id: string;
  label: string;
}): void {
  test(`bare motion remembers ${id} without adding theme to the URL`, async ({
    page,
  }) => {
    await page.addInitScript((choice) => {
      return localStorage.setItem("video-theme-active:v1", choice);
    }, id);
    const discovery = await _holdWarmDiscovery(page);
    discovery.resolve();
    await page.goto("/motion.html");
    await expect(await _openMotionPicker(page)).toHaveValue(label);
    expect(new URL(page.url()).searchParams.has("theme")).toBe(false);
  });
}

function _registerHeaderThemePick(): void {
  test("the Atlas header changes the theme without a preview", async ({
    page,
  }) => {
    await page.goto("/motion.html");
    const picker = page.getByRole("banner").getByRole("combobox", {
      name: "Atlas theme",
      exact: true,
    });
    await expect(picker).toHaveValue("Avandar Daylight (built-in)");
    await picker.click();
    await page
      .getByRole("option", { name: "Avandar Night (built-in)" })
      .click();
    await expect(page).toHaveURL(/theme=avandar-night/);
    await page.getByRole("link", { name: "Compositions", exact: true }).click();
    await expect(picker).toHaveValue("Avandar Night (built-in)");

    await page.setViewportSize({ width: 390, height: 844 });
    const poster = page
      .getByRole("button", {
        name: "Explore Brand lockup and call to action",
        exact: true,
      })
      .locator("img");
    await expect(poster).toHaveAttribute(
      "src",
      "assets/atlas/avandar-night/brand-lockup.jpg",
    );
    await picker.click();
    await page
      .getByRole("option", { name: "Paper (built-in)", exact: true })
      .click();
    await expect(poster).toHaveAttribute(
      "src",
      "assets/atlas/folio/brand-lockup.jpg",
    );
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}

function _registerHeaderThemeLabelFit(): void {
  [521, 761].forEach((width) => {
    test(`the Atlas header shows the full theme name at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/motion.html");
      const picker = page.getByRole("banner").getByRole("combobox", {
        name: "Atlas theme",
        exact: true,
      });
      await expect(picker).toHaveValue("Avandar Daylight (built-in)");
      const { availableWidth, labelWidth } = await picker.evaluate(
        async (input) => {
          await document.fonts.ready;
          const context = document.createElement("canvas").getContext("2d");
          if (!(input instanceof HTMLInputElement) || !context) {
            throw new Error("Cannot measure the Atlas theme input.");
          }
          const style = window.getComputedStyle(input);
          context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
          return {
            availableWidth:
              input.clientWidth -
              Number.parseFloat(style.paddingLeft) -
              Number.parseFloat(style.paddingRight),
            labelWidth: context.measureText(input.value).width,
          };
        },
      );
      expect(availableWidth).toBeGreaterThanOrEqual(labelWidth);
    });
  });
}

/** Registers the theme navigation scenarios after the base navigation tests. */
export function registerMotionThemeNavigationTests(): void {
  _registerHeaderThemePick();
  _registerHeaderThemeLabelFit();
  ["compositions", "films", "helpers"].forEach((section) => {
    ["classic", "warm", undefined].forEach((theme) => {
      _registerSectionTheme({ section, theme });
    });
  });
  _registerPendingPick({ id: "avandar-night", label: "Avandar Night" });
  _registerPendingPick({ id: "folio", label: "Paper" });
  _registerBack();
  _registerDiscovery();
  _registerAcknowledgement();
  _registerDestination({
    query: "section=helpers&film=shot-vocabulary",
    section: "Sample films",
  });
  _registerDestination({
    query: "section=films&helper=erase-mask",
    section: "Helpers",
  });
  _registerDestination({
    query: "section=missing&film=missing",
    section: "Motions",
  });
  _registerRememberedTheme({ id: "folio", label: "Paper (built-in)" });
  _registerRememberedTheme({ id: "warm", label: "Warm" });
}
