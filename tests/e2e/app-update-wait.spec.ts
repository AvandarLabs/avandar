import { expect, test as base } from "./fixtures/e2e.fixture";
import {
  deleteE2ECaseTypes,
  insertE2ECaseType,
} from "./helpers/insertE2ECaseType";
import { ReleasableApp } from "./helpers/ReleasableApp";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { LONG_WAIT, MEDIUM_WAIT } from "./helpers/timeouts";
import { installDuckDbExtensionCache } from "./setup/installDuckDbExtensionCache";
import { stubFeaturebaseSdk } from "./setup/stubFeaturebaseSdk";
import { stubTurnstileScript } from "./setup/stubTurnstileScript";
import type { Locator, Page } from "@playwright/test";

// In headless WebKit, temporary contexts can lose Cache Storage entries on
// reload. The visitor test checks data across reloads, so it uses a disposable
// persistent profile. Other tests retain the shared fixture.
const test = base.extend<{ persistentPage: Page }>({
  persistentPage: async (
    { page, browserName, playwright, baseURL },
    use,
    testInfo,
  ) => {
    if (browserName !== "webkit") {
      await use(page);
      return;
    }
    const context = await playwright.webkit.launchPersistentContext(
      testInfo.outputPath("webkit-profile"),
      { baseURL, headless: true, reducedMotion: "reduce" },
    );
    try {
      await installDuckDbExtensionCache(context);
      await stubFeaturebaseSdk(context);
      await stubTurnstileScript(context);
      const persistentPage = await context.newPage();
      await use(persistentPage);
    } finally {
      await context.close();
    }
  },
});

/** Any address that reads the main table before a visitor signs in. */
const PUBLIC_PAGE_PATH = "/d/no-such-page";

/** Where the offline chat model is stored. It is far too large to lose. */
const CHAT_MODEL_CACHE_NAME = "webllm/model";
const CHAT_MODEL_PATH = "/offline-model-test";

/** Longer than a saved answer counts as fresh, so the next visit asks again. */
const LONGER_THAN_SAVED_ANSWERS_STAY_FRESH_MS = 7 * 60_000;

test.use({ baseURL: ReleasableApp.url, headless: true });

let app: Awaited<ReturnType<typeof ReleasableApp.start>> | undefined;

test.beforeAll(async () => {
  test.setTimeout(300_000);
  app = await ReleasableApp.start();
});

test.afterAll(async () => {
  await app?.stop();
});

test.beforeEach(async () => {
  _getApp().setRelease("installed");
  _getApp().setMainTable("present");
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
async function _expectToReachNewerRelease(
  options: Readonly<{ page: Page; startWait?: () => Promise<void> }>,
): Promise<void> {
  const { page, startWait } = options;
  if (startWait === undefined) {
    await expect(_getUpdateScreen(page)).toBeVisible({ timeout: MEDIUM_WAIT });
  }
  // Client-side navigation can start the first retry before the click returns.
  const firstReload = page.waitForEvent("load", { timeout: LONG_WAIT });
  const advanceToFirstRetry = async () => {
    await startWait?.();
    await expect(_getUpdateScreen(page)).toBeVisible({ timeout: MEDIUM_WAIT });
    await page.clock.fastForward("00:05");
  };
  await Promise.all([firstReload, advanceToFirstRetry()]);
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
  persistentPage: page,
}) => {
  await page.clock.install();
  await page.goto(PUBLIC_PAGE_PATH);
  await _waitForSavedCopy(page);
  await page.evaluate(
    async ({ cacheName, modelPath }) => {
      const modelCache = await caches.open(cacheName);
      await modelCache.put(modelPath, new Response("offline model"));
    },
    { cacheName: CHAT_MODEL_CACHE_NAME, modelPath: CHAT_MODEL_PATH },
  );

  const pauseAt = await page.evaluate(() => {
    return Date.now() + 1_000;
  });
  await page.clock.pauseAt(pauseAt);
  _getApp().setMainTable("missing");
  await page.goto(PUBLIC_PAGE_PATH);
  await _expectToReachNewerRelease({ page });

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
  await page.clock.install();
  await page.goto("/signin");
  await page.getByLabel("Email").fill(e2eWorkerDb.primaryUser.email);
  await page
    .getByRole("textbox", { name: "Password" })
    .fill(e2eWorkerDb.primaryUser.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(new RegExp(`/${e2eWorkerDb.workspaceSlug}`), {
    timeout: LONG_WAIT,
  });
  await _waitForSavedCopy(page);
  await page.clock.fastForward(LONGER_THAN_SAVED_ANSWERS_STAY_FRESH_MS);

  _getApp().setMainTable("missing");
  await page.goto(`/${e2eWorkerDb.workspaceSlug}/dashboards`);
  await _expectToReachNewerRelease({ page });

  await expect(page).toHaveURL(
    new RegExp(`/${e2eWorkerDb.workspaceSlug}/dashboards`),
  );
  await expect(
    page.getByRole("button", { name: "Create a dashboard" }).first(),
  ).toBeVisible({ timeout: MEDIUM_WAIT });
});

test("a network failure shows the usual error screen", async ({ page }) => {
  await page.clock.install();
  await page.goto(PUBLIC_PAGE_PATH);
  await _waitForSavedCopy(page);

  _getApp().setMainTable("unreachable");
  await page.goto(PUBLIC_PAGE_PATH);

  await expect(
    page.getByRole("heading", { name: "Something went wrong" }),
  ).toBeVisible({ timeout: LONG_WAIT });
  await expect(_getUpdateScreen(page)).toHaveCount(0);
});

test("a signed-in person opening a case type during an update sees the update screen", async ({
  page,
  e2eWorkerDb,
}) => {
  const supabaseAdminClient = createSupabaseAdminClient();
  const workspaceId = await getWorkspaceIdBySlug({
    supabaseAdminClient,
    slug: e2eWorkerDb.workspaceSlug,
  });
  const caseType = await insertE2ECaseType({
    supabaseAdminClient,
    workspaceId,
    name: "Update Wait Case",
  });
  const workspaceRefetch = Promise.withResolvers<void>();
  try {
    await page.clock.install();
    await page.goto("/signin");
    await page.getByLabel("Email").fill(e2eWorkerDb.primaryUser.email);
    await page
      .getByRole("textbox", { name: "Password" })
      .fill(e2eWorkerDb.primaryUser.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(new RegExp(`/${e2eWorkerDb.workspaceSlug}`), {
      timeout: LONG_WAIT,
    });
    await _waitForSavedCopy(page);
    const link = page.getByRole("link", { name: "Update Wait Case" });
    await expect(link).toBeVisible({ timeout: MEDIUM_WAIT });
    // Keep any background refetch pending until the case-type click starts.
    await page.route("**/rest/v1/workspace_memberships?**", async (route) => {
      if (route.request().method() === "GET") {
        await workspaceRefetch.promise;
      }
      await route.continue();
    });
    await page.clock.fastForward(LONGER_THAN_SAVED_ANSWERS_STAY_FRESH_MS);
    await _expectToReachNewerRelease({
      page,
      startWait: async () => {
        _getApp().setMainTable("missing");
        await link.dispatchEvent("click");
        workspaceRefetch.resolve();
        await expect(_getUpdateScreen(page)).toBeVisible({
          timeout: MEDIUM_WAIT,
        });
        // The fallback may stay mounted behind the update screen, where it is
        // inert.
        await expect(
          page
            .locator("body > :not([inert])")
            .getByText("This case type failed to load"),
        ).toHaveCount(0);
      },
    });
  } finally {
    workspaceRefetch.resolve();
    await deleteE2ECaseTypes({ supabaseAdminClient, ids: [caseType.id] });
  }
});
