import { expect, test } from "./fixtures/e2e.fixture";
import { signInWithEmailPassword } from "./helpers/auth";
import { ReleasableApp } from "./helpers/ReleasableApp";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import type { Locator, Page } from "@playwright/test";

/** Any address that reads the main table before a visitor signs in. */
const PUBLIC_PAGE_PATH = "/d/no-such-page";

/** Where the offline chat model is stored. It is far too large to lose. */
const CHAT_MODEL_CACHE_NAME = "webllm/model";
const CHAT_MODEL_PATH = "/offline-model-test";

/** Longer than a saved answer counts as fresh, so the next visit asks again. */
const LONGER_THAN_SAVED_ANSWERS_STAY_FRESH = "07:00";

test.use({ baseURL: ReleasableApp.url, headless: true });

let app: Awaited<ReturnType<typeof ReleasableApp.start>> | undefined;

test.beforeAll(async ({}, testInfo) => {
  testInfo.setTimeout(300_000);
  app = await ReleasableApp.start();
});

test.afterAll(async () => {
  await app?.stop();
});

test.beforeEach(async ({ page }) => {
  _getApp().setRelease("installed");
  _getApp().setMainTable("present");
  await page.clock.install();
});

function _getApp(): Awaited<ReturnType<typeof ReleasableApp.start>> {
  if (app === undefined) {
    throw new Error("The release and API servers are not running");
  }
  return app;
}

function _getUpdateScreen(page: Page): Locator {
  return page.getByRole("dialog", { name: "Avandar is being updated" });
}

function _countServiceWorkers(page: Page): Promise<number> {
  return page.evaluate(async () => {
    return (await navigator.serviceWorker.getRegistrations()).length;
  });
}

function _hasAppPrecache(page: Page): Promise<boolean> {
  return page.evaluate(async () => {
    return (await caches.keys()).some((name) => {
      return name.startsWith("workbox-precache");
    });
  });
}

/** Resolves once this browser runs the app from its own saved copy. */
async function _waitForSavedCopy(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect
    .poll(() => {
      return page.evaluate(() => {
        return navigator.serviceWorker.controller !== null;
      });
    })
    .toBe(true);
  expect(await _hasAppPrecache(page)).toBe(true);
}

/**
 * From the update screen to the newer release, touching nothing: one try while
 * the previous release is still served, and one after the newer one is live.
 */
async function _expectToReachNewerRelease(page: Page): Promise<void> {
  await expect(_getUpdateScreen(page)).toBeVisible({ timeout: MEDIUM_WAIT });

  const firstReload = page.waitForEvent("load", { timeout: LONG_WAIT });
  await page.clock.fastForward("00:05");
  await firstReload;
  await expect(_getUpdateScreen(page)).toBeVisible({ timeout: MEDIUM_WAIT });
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-release",
    "newer",
  );
  expect(await _countServiceWorkers(page)).toBe(0);
  expect(await _hasAppPrecache(page)).toBe(false);

  _getApp().setRelease("newer");
  _getApp().setMainTable("present");
  await page.clock.fastForward("01:00");

  await expect(page.locator("html")).toHaveAttribute("data-release", "newer", {
    timeout: MEDIUM_WAIT,
  });
  await expect(_getUpdateScreen(page)).toBeHidden();
}

test("a visitor waits out an update and lands on the newer app", async ({
  page,
}) => {
  await page.goto(PUBLIC_PAGE_PATH);
  await _waitForSavedCopy(page);
  await page.evaluate(
    async ({ cacheName, modelPath }) => {
      const modelCache = await caches.open(cacheName);
      await modelCache.put(modelPath, new Response("offline model"));
    },
    { cacheName: CHAT_MODEL_CACHE_NAME, modelPath: CHAT_MODEL_PATH },
  );

  _getApp().setMainTable("missing");
  await page.goto(PUBLIC_PAGE_PATH);
  await _expectToReachNewerRelease(page);

  expect(
    await page.evaluate(
      async ({ cacheName, modelPath }) => {
        const model = await caches.match(modelPath, { cacheName });
        return model?.text();
      },
      { cacheName: CHAT_MODEL_CACHE_NAME, modelPath: CHAT_MODEL_PATH },
    ),
  ).toBe("offline model");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible({
    timeout: MEDIUM_WAIT,
  });
  await page.clock.fastForward("01:01");
  await expect
    .poll(
      () => {
        return page.evaluate(async () => {
          const registration = await navigator.serviceWorker.getRegistration();
          return registration?.active?.state;
        });
      },
      { timeout: MEDIUM_WAIT },
    )
    .toBe("activated");
  expect(await _hasAppPrecache(page)).toBe(true);
});

test("a signed-in person waits out an update and lands on the newer app", async ({
  page,
  e2eWorkerDb,
}) => {
  await signInWithEmailPassword(page, {
    ...e2eWorkerDb.primaryUser,
    workspaceSlug: e2eWorkerDb.workspaceSlug,
  });
  await _waitForSavedCopy(page);
  await page.clock.fastForward(LONGER_THAN_SAVED_ANSWERS_STAY_FRESH);

  _getApp().setMainTable("missing");
  await page.goto(`/${e2eWorkerDb.workspaceSlug}/dashboards`);
  await _expectToReachNewerRelease(page);

  await expect(page).toHaveURL(
    new RegExp(`/${e2eWorkerDb.workspaceSlug}/dashboards`),
  );
  await expect(
    page.getByRole("button", { name: "Create a dashboard" }).first(),
  ).toBeVisible({ timeout: MEDIUM_WAIT });
});

test("a network failure shows the usual error screen", async ({ page }) => {
  await page.goto(PUBLIC_PAGE_PATH);
  await _waitForSavedCopy(page);

  _getApp().setMainTable("unreachable");
  await page.goto(PUBLIC_PAGE_PATH);

  await expect(
    page.getByRole("heading", { name: "Something went wrong" }),
  ).toBeVisible({ timeout: LONG_WAIT });
  await expect(_getUpdateScreen(page)).toHaveCount(0);
});
