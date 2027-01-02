import { expect } from "../fixtures/e2e.fixture";
import { readDraft, seedDataPageWithDraft } from "./dataPageHelpers";
import { getPageFilterBlock } from "./pageFilters/pageFilterBlocksHelpers";
import {
  addCountyFilter,
  chooseCounty,
} from "./pageFilters/pageFilterControlsHelpers";
import { parseDataPageIdFromEditorUrl } from "./parseDataPageIdFromEditorUrl";
import { deleteDataPagesByIds } from "./seedDataPage";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./supabaseAdminClient";
import { LONG_WAIT } from "./timeouts";
import type { E2EWorkerDb } from "../fixtures/e2e.fixture";
import type { DevDataPage } from "./openDevDataPage";
import type { Browser, BrowserContext, Locator, Page } from "@playwright/test";

type Admin = ReturnType<typeof createSupabaseAdminClient>;
type Choice = "Keep mine as a copy" | "Show their version";

type TriggerOptions = {
  fixturePage: Page;
  other: BrowserContext;
  path: string;
  saveHeld: Promise<void>;
  admin: Admin;
  original: string;
};

async function _triggerSaveConflict({
  fixturePage,
  other,
  path,
  saveHeld,
  admin,
  original,
}: Readonly<TriggerOptions>) {
  const first = await fixturePage.context().newPage();
  const second = await other.newPage();
  await first.goto(path);
  await second.goto(path);
  await expect(first.getByLabel("Page title")).toBeVisible({
    timeout: LONG_WAIT,
  });
  await expect(second.getByLabel("Page title")).toBeVisible({
    timeout: LONG_WAIT,
  });
  await second.route("**/rpc/rpc_data_pages__save_draft", async (route) => {
    await saveHeld;
    await route.continue();
  });
  const total = getPageFilterBlock({ page: second, name: "total" });
  await total.getByRole("textbox", { name: "Title" }).fill("My cases");
  await addCountyFilter(second);
  await chooseCounty({ page: second, county: "Kern" });
  await first.getByLabel("Page title").fill("Their page");
  await expect
    .poll(
      async () => {
        return (await readDraft({ admin, dataPageId: original })).header.title;
      },
      { timeout: LONG_WAIT },
    )
    .toBe("Their page");
  return { first, second, total };
}

async function _checkLockedControls(second: Page): Promise<Locator> {
  const band = second.getByRole("alert");
  await expect(band).toBeVisible({ timeout: LONG_WAIT });
  await expect(second.getByLabel("Page title")).toHaveCount(0);
  await expect(second.getByRole("textbox", { name: "Title" })).toHaveCount(0);
  await expect(second.getByRole("button", { name: "Edit number" })).toHaveCount(
    0,
  );
  await expect(
    second.getByRole("button", { name: "Add page filter" }),
  ).toHaveCount(0);
  await expect(
    second.getByRole("button", { name: "Undo", exact: true }),
  ).toBeDisabled();
  await expect(
    second.getByRole("button", { name: "Redo", exact: true }),
  ).toBeDisabled();
  return band;
}

type RecoveredPage = {
  choice: Choice;
  first: Page;
  second: Page;
  total: Locator;
  ids: string[];
  admin: Admin;
};

async function _checkRecoveredPage({
  choice,
  first,
  second,
  total,
  ids,
  admin,
}: Readonly<RecoveredPage>): Promise<void> {
  if (choice === "Keep mine as a copy") {
    await expect(second).not.toHaveURL(first.url(), {
      timeout: LONG_WAIT,
    });
    const copy = parseDataPageIdFromEditorUrl(second.url());
    if (!copy) {
      throw new Error("No copy id in editor URL");
    }
    ids.push(copy);
    const stored = await readDraft({ admin, dataPageId: copy });
    expect(JSON.stringify(stored.blocks)).toContain("My cases");
    expect(stored.filters).toHaveLength(1);
    expect(JSON.stringify(stored.filters)).toContain("county");
    await expect(total.getByRole("textbox", { name: "Title" })).toHaveValue(
      "My cases",
    );
    await expect(
      second.getByRole("button", { name: /county, Kern/i }),
    ).toBeVisible();
  } else {
    await expect(second.getByLabel("Page title")).toHaveValue("Their page");
  }
}

async function _checkEditablePage({
  second,
  total,
}: Readonly<{ second: Page; total: Locator }>): Promise<void> {
  await expect(second.getByLabel("Page title")).toBeEditable();
  await expect(
    second.getByRole("button", { name: "Add page filter" }),
  ).toBeVisible();
  await expect(
    total.getByRole("button", { name: "Edit number" }),
  ).toBeVisible();
  await second.getByLabel("Page title").fill("Editable again");
  await expect(second.getByLabel("Page title")).toHaveValue("Editable again");
}

type Options = {
  browser: Browser;
  baseURL: string | undefined;
  e2eWorkerDb: E2EWorkerDb;
  fixturePage: Page;
  devPage: DevDataPage;
  choice: Choice;
};

/** Checks editor locks during a save conflict and unlocks after recovery. */
export async function verifySaveConflictRecovery(
  options: Readonly<Options>,
): Promise<void> {
  const { browser, baseURL, e2eWorkerDb, fixturePage, devPage, choice } =
    options;
  const admin = createSupabaseAdminClient();
  const workspaceId = await getWorkspaceIdBySlug({
    supabaseAdminClient: admin,
    slug: e2eWorkerDb.workspaceSlug,
  });
  const original = await seedDataPageWithDraft({
    admin,
    workspaceId,
    ownerEmail: e2eWorkerDb.primaryUser.email,
    document: await devPage.read(),
  });
  const ids = [original];
  let other: BrowserContext | undefined;
  const { promise: saveHeld, resolve: releaseSave } =
    Promise.withResolvers<void>();
  try {
    const storageState = await fixturePage.context().storageState();
    other = await browser.newContext({ baseURL, storageState });
    const { first, second, total } = await _triggerSaveConflict({
      fixturePage,
      other,
      path: `/${e2eWorkerDb.workspaceSlug}/dashboards/edit/${original}`,
      saveHeld,
      admin,
      original,
    });
    releaseSave();
    const band = await _checkLockedControls(second);
    await band.getByRole("button", { name: choice }).click();
    await _checkRecoveredPage({ choice, first, second, total, ids, admin });
    await _checkEditablePage({ second, total });
  } finally {
    releaseSave();
    try {
      await other?.close();
    } finally {
      await deleteDataPagesByIds({ admin, dataPageIds: ids });
    }
  }
}
