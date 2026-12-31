import { test, expect } from "@playwright/test";
import { ShowcaseScreenshots } from "../helpers/ShowcaseScreenshots";
import { getDashboardContinuityFromPlayback } from "./helpers/getDashboardContinuityFromPlayback";

test("the dashboard retains all six bars during continuous composition playback", async ({
  page,
  baseURL,
}) => {
  const result = await getDashboardContinuityFromPlayback({
    page,
    baseUrl: baseURL,
  });
  expect(result).toEqual({
    replacements: 0,
    emptyFrames: 0,
    originalChartConnected: true,
  });
});
test("composition search finds retrieval tags and shows creative direction", async ({
  page,
}) => {
  await page.goto("/motion.html?section=compositions");
  const search = page.getByRole("searchbox", { name: "Search compositions" });
  await search.fill("persistent identity");
  const cards = page.getByRole("button", { name: /^Explore / });
  await expect(cards).toHaveCount(1);
  await page
    .getByRole("button", { name: "Explore Shared-object handoff" })
    .click();
  const dialog = page.getByRole("dialog");
  const guide = dialog.getByRole("region", { name: "Reuse this study" });
  await expect(
    guide.getByText("Creative direction", { exact: true }),
  ).toBeVisible();
  await expect(
    guide.getByText("Keywords / tags", { exact: true }),
  ).toBeVisible();
  await expect(guide).toContainText("persistent identity");
  await expect(guide).toContainText(
    "Keep the movement purposeful and traceable",
  );
  await guide.locator("dl").screenshot({
    path: ShowcaseScreenshots.getPathFromFilename({
      filename: "composition-reuse-metadata.png",
    }),
  });
  await page.keyboard.press("Escape");
  await search.fill("purposeful and traceable");
  await expect(cards).toHaveCount(1);
});
test("composition categories filter the cards and count their entries", async ({
  page,
}) => {
  await page.goto("/motion.html?section=compositions");
  const sidebar = page.getByRole("complementary", {
    name: "Composition categories",
  });
  const transitions = sidebar.getByRole("button", { name: /^Transitions/ });
  const count = Number(
    await transitions.locator(".category-count").textContent(),
  );
  await transitions.click();
  await expect(transitions).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/category=transitions/);
  await expect(page.getByRole("button", { name: /^Explore / })).toHaveCount(
    count,
  );
});

const scenes = [
  ["compositions", "brand-lockup"],
  ["films", "shot-vocabulary"],
];

test("a scene with failed fonts can retry by reopening the preview", async ({
  page,
}) => {
  await page.route("**/fonts/**", (route) => {
    return route.abort();
  });
  await page.goto("/motion.html?section=compositions&film=brand-lockup");
  const dialog = page.getByRole("dialog");
  const alert = dialog.getByRole("alert");
  await expect(alert).toContainText("Required local fonts failed to load");
  await expect(alert).toContainText("close and reopen this preview");
  const download = dialog.getByRole("button", { name: "Download MP4" });
  await expect(download).toBeDisabled();
  await page.unroute("**/fonts/**");
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Explore Brand lockup and call to action" })
    .click();
  await expect(download).toBeEnabled();
});

scenes.forEach(([section, id]) => {
  ["avandar-daylight", "avandar-night"].forEach((theme) => {
    test(`scene export matches the acknowledged ${theme} preview for ${id}`, async ({
      page,
    }) => {
      await page.route("**/api/exports", (route) => {
        return route.fulfill({
          status: 409,
          json: { message: "Captured export options" },
        });
      });
      await page.goto(
        `/motion.html?section=${section}&film=${id}&theme=${theme}`,
      );
      const dialog = page.getByRole("dialog");
      await expect(
        dialog.getByRole("tab", { name: "Design tokens" }),
      ).toHaveCount(0);
      const settings = dialog.locator("[data-acknowledged-theme-hash]");
      await expect(settings).toHaveAttribute(
        "data-acknowledged-theme-hash",
        /.+/,
      );
      const hash = await settings.getAttribute("data-acknowledged-theme-hash");
      await expect(settings).toHaveAttribute(
        "data-acknowledged-request-key",
        new RegExp(`^${id}:r[0-9]+:${hash}:`),
      );
      const exporting = page.waitForRequest((request) => {
        return (
          request.method() === "POST" &&
          new URL(request.url()).pathname === "/api/exports"
        );
      });
      await dialog.getByRole("button", { name: "Download MP4" }).click();
      const body = (await exporting).postDataJSON();
      expect(body.id).toBe(id);
      expect(body.options).toEqual({ captions: true, theme: { id: theme } });
    });
  });
});

declare global {
  interface Window {
    heldThemeReply?: MessageEvent;
  }
}

test("scene download waits for the current acknowledgement after a stale reply", async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (window !== window.top) {
      return;
    }
    window.addEventListener(
      "message",
      (event) => {
        if (
          event.isTrusted &&
          event.data?.type === "film-theme" &&
          event.data.fitOk &&
          event.data.fontsReady
        ) {
          event.stopImmediatePropagation();
          window.heldThemeReply = event;
        }
      },
      true,
    );
  });
  await page.route("**/api/exports", (route) => {
    return route.fulfill({
      status: 409,
      json: { message: "Captured export options" },
    });
  });
  await page.goto(
    "/motion.html?section=compositions&film=brand-lockup&theme=avandar-night",
  );
  const download = page
    .getByRole("dialog")
    .getByRole("button", { name: /Applying design tokens|Download MP4/ });
  await expect(download).toBeDisabled();
  await page.waitForFunction(() => {
    return Boolean(window.heldThemeReply);
  });
  await page.evaluate(() => {
    const event = window.heldThemeReply!;
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { ...event.data, requestKey: `${event.data.requestKey}-stale` },
        origin: event.origin,
        source: event.source,
      }),
    );
  });
  await page.evaluate(() => {
    return new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          resolve();
        });
      });
    });
  });
  await expect(download).toBeDisabled();
  await page.evaluate(() => {
    const event = window.heldThemeReply!;
    window.dispatchEvent(
      new MessageEvent("message", {
        data: event.data,
        origin: event.origin,
        source: event.source,
      }),
    );
  });
  await expect(download).toBeEnabled();
  const exporting = page.waitForRequest((request) => {
    return (
      request.method() === "POST" &&
      new URL(request.url()).pathname === "/api/exports"
    );
  });
  await download.click();
  const body = (await exporting).postDataJSON();
  expect(body.id).toBe("brand-lockup");
  expect(body.options).toEqual({
    captions: true,
    theme: { id: "avandar-night" },
  });
});
