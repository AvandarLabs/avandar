import { expect, test } from "./fixtures/e2e.fixture";
import "./helpers/dataPageAccessScenarios";
import { readDraft, seedDataPageWithDraft } from "./helpers/dataPageHelpers";
import { parseDataPageIdFromEditorUrl } from "./helpers/parseDataPageIdFromEditorUrl";
import { getPageFilterBlock } from "./helpers/pageFilters/pageFilterBlocksHelpers";
import { addCountyFilter, chooseCounty } from "./helpers/pageFilters/pageFilterControlsHelpers";
import { setUpPageFilterSuite } from "./helpers/pageFilters/setUpPageFilterSuite";
import {
  registerDataPageConflictScenarios,
  registerDataPageSignOutScenario,
} from "./helpers/registerDataPageConflictScenarios";
import { deleteDataPagesByIds } from "./helpers/seedDataPage";
import { signInToDataPageWorkspace } from "./helpers/signInToDataPageWorkspace";
import { createSupabaseAdminClient, getWorkspaceIdBySlug } from "./helpers/supabaseAdminClient";
import { LONG_WAIT } from "./helpers/timeouts";

test("a created page keeps its title and text after reloading", async ({
  page,
  e2eWorkerDb,
}) => {
  const admin = createSupabaseAdminClient();
  const { workspaceSlug, primaryUser } = e2eWorkerDb;
  const ids: string[] = [];
  try {
    await signInToDataPageWorkspace({
      page,
      options: { ...primaryUser, workspaceSlug },
    });
    await page.getByRole("link", { name: "Dashboards" }).click();
    await page
      .getByRole("button", { name: "Create a dashboard" })
      .first()
      .click();
    await expect(page).toHaveURL(
      new RegExp(`/${workspaceSlug}/dashboards/edit/`),
      { timeout: LONG_WAIT },
    );
    const id = parseDataPageIdFromEditorUrl(page.url());
    if (!id) {
      throw new Error("No page id in editor URL");
    }
    ids.push(id);
    await page.getByLabel("Page title").fill("County report");
    await page.getByLabel("Page title").press("Enter");
    await page.keyboard.type("Cases fell this month.");
    await expect
      .poll(
        async () => {
          return JSON.stringify(await readDraft({ admin, dataPageId: id }));
        },
        { timeout: LONG_WAIT },
      )
      .toContain("County report");
    await expect
      .poll(
        async () => {
          return JSON.stringify(await readDraft({ admin, dataPageId: id }));
        },
        { timeout: LONG_WAIT },
      )
      .toContain("Cases fell this month.");
    await expect(
      page.getByRole("paragraph").filter({ hasText: /^Saved$/ }),
    ).toBeVisible({ timeout: LONG_WAIT });
    await page.reload();
    await expect(page.getByLabel("Page title")).toHaveValue("County report");
    await expect(page.getByLabel("Page content")).toContainText(
      "Cases fell this month.",
    );
    await page.getByRole("link", { name: "Dashboards" }).click();
    await expect(
      page.getByText("County report", { exact: true }),
    ).toBeVisible();
  } finally {
    await deleteDataPagesByIds({ admin, dataPageIds: ids });
  }
});

test("an offline edit can be saved after reconnecting", async ({
  page,
  context,
  e2eWorkerDb,
}) => {
  const admin = createSupabaseAdminClient();
  const { workspaceSlug, primaryUser } = e2eWorkerDb;
  const ids: string[] = [];
  try {
    await signInToDataPageWorkspace({
      page,
      options: { ...primaryUser, workspaceSlug },
    });
    await page.getByRole("link", { name: "Dashboards" }).click();
    await page
      .getByRole("button", { name: "Create a dashboard" })
      .first()
      .click();
    await expect(page.getByLabel("Page title")).toBeVisible({
      timeout: LONG_WAIT,
    });
    const id = parseDataPageIdFromEditorUrl(page.url());
    if (!id) {
      throw new Error("No page id in editor URL");
    }
    ids.push(id);
    await context.setOffline(true);
    await page.getByLabel("Page content").click();
    await page.keyboard.type("An offline note.");
    await expect(
      page.getByRole("paragraph").filter({ hasText: /^Not saved yet$/ }),
    ).toBeVisible({ timeout: LONG_WAIT });
    await page.getByRole("button", { name: "Try again" }).click();
    await context.setOffline(false);
    await expect(
      page.getByRole("paragraph").filter({ hasText: /^Saved$/ }),
    ).toBeVisible({ timeout: LONG_WAIT });
    await expect
      .poll(
        async () => {
          return JSON.stringify(await readDraft({ admin, dataPageId: id }));
        },
        { timeout: LONG_WAIT },
      )
      .toContain("An offline note.");
  } finally {
    await context.setOffline(false);
    await deleteDataPagesByIds({ admin, dataPageIds: ids });
  }
});

registerDataPageConflictScenarios();

test.describe("editing after a save conflict", () => {
  const { withPage } = setUpPageFilterSuite();

  (["Keep mine as a copy", "Show their version"] as const).forEach((choice) => {
    test(`the page locks during a conflict and unlocks after ${choice}`, async ({
      browser,
      baseURL,
      e2eWorkerDb,
    }) => {
      await withPage({ browser, baseURL, e2eWorkerDb, run: async (fixturePage, devPage) => {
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
        const other = await browser.newContext({
          baseURL,
          storageState: await fixturePage.context().storageState(),
        });
        let releaseSave: () => void = () => {};
        const saveHeld = new Promise<void>((resolve) => { releaseSave = resolve; });
        try {
          const first = await fixturePage.context().newPage();
          const second = await other.newPage();
          const path = `/${e2eWorkerDb.workspaceSlug}/dashboards/edit/${original}`;
          await first.goto(path);
          await second.goto(path);
          await expect(first.getByLabel("Page title")).toBeVisible({ timeout: LONG_WAIT });
          await expect(second.getByLabel("Page title")).toBeVisible({ timeout: LONG_WAIT });
          await second.route("**/rpc/rpc_data_pages__save_draft", async (route) => {
            await saveHeld;
            await route.continue();
          });
          const total = getPageFilterBlock({ page: second, name: "total" });
          await total.getByRole("textbox", { name: "Title" }).fill("My cases");
          await addCountyFilter(second);
          await chooseCounty({ page: second, county: "Kern" });
          await first.getByLabel("Page title").fill("Their page");
          await expect.poll(async () => (await readDraft({ admin, dataPageId: original })).header.title,
            { timeout: LONG_WAIT }).toBe("Their page");
          releaseSave();
          const band = second.getByRole("alert");
          await expect(band).toBeVisible({ timeout: LONG_WAIT });
          await expect(second.getByLabel("Page title")).toHaveCount(0);
          await expect(second.getByRole("textbox", { name: "Title" })).toHaveCount(0);
          await expect(second.getByRole("button", { name: "Edit number" })).toHaveCount(0);
          await expect(second.getByRole("button", { name: "Add page filter" })).toHaveCount(0);
          await expect(second.getByRole("button", { name: "Undo", exact: true })).toBeDisabled();
          await expect(second.getByRole("button", { name: "Redo", exact: true })).toBeDisabled();
          await band.getByRole("button", { name: choice }).click();
          if (choice === "Keep mine as a copy") {
            await expect(second).not.toHaveURL(first.url(), { timeout: LONG_WAIT });
            const copy = parseDataPageIdFromEditorUrl(second.url());
            if (!copy) throw new Error("No copy id in editor URL");
            ids.push(copy);
            const stored = await readDraft({ admin, dataPageId: copy });
            expect(JSON.stringify(stored.blocks)).toContain("My cases");
            expect(stored.filters).toHaveLength(1);
            expect(JSON.stringify(stored.filters)).toContain("county");
            await expect(total.getByRole("textbox", { name: "Title" })).toHaveValue("My cases");
            await expect(second.getByRole("button", { name: /county, Kern/i })).toBeVisible();
          } else {
            await expect(second.getByLabel("Page title")).toHaveValue("Their page");
          }
          await expect(second.getByLabel("Page title")).toBeEditable();
          await expect(second.getByRole("button", { name: "Add page filter" })).toBeVisible();
          await expect(total.getByRole("button", { name: "Edit number" })).toBeVisible();
          await second.getByLabel("Page title").fill("Editable again");
          await expect(second.getByLabel("Page title")).toHaveValue("Editable again");
        } finally {
          releaseSave();
          await other.close();
          await deleteDataPagesByIds({ admin, dataPageIds: ids });
        }
      } });
    });
  });
});

registerDataPageSignOutScenario();

test("a page keeps text typed just before its tab closes", async ({
  page,
  e2eWorkerDb,
}) => {
  const admin = createSupabaseAdminClient();
  const { workspaceSlug, primaryUser } = e2eWorkerDb;
  const ids: string[] = [];
  try {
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
    const id = parseDataPageIdFromEditorUrl(page.url());
    if (!id) {
      throw new Error("No page id in editor URL");
    }
    ids.push(id);
    await expect(page.getByLabel("Page title")).toBeFocused();
    await page.getByLabel("Page content").click();
    await expect(page.getByLabel("Page content")).toBeFocused();
    // Hold the ordinary debounce while the real browser closes the tab.
    await page.clock.install();
    const pauseAt = await page.evaluate(() => {
      return Date.now() + 1000;
    });
    await page.clock.pauseAt(pauseAt);
    await page.keyboard.type("Last words");
    const typedAt = Date.now();
    await expect(page.getByLabel("Page content")).toContainText("Last words");
    expect(Date.now() - typedAt).toBeLessThan(1000);
    await Promise.all([
      page.waitForEvent("close"),
      page.waitForEvent("dialog").then(async (dialog) => {
        expect(dialog.type()).toBe("beforeunload");
        await dialog.accept();
      }),
      page.close({ runBeforeUnload: true }),
    ]);
    await expect
      .poll(
        async () => {
          return JSON.stringify(await readDraft({ admin, dataPageId: id }));
        },
        { timeout: LONG_WAIT },
      )
      .toContain("Last words");
  } finally {
    await deleteDataPagesByIds({ admin, dataPageIds: ids });
  }
});

test("Stay keeps a competing edit typed just before closing available as a saved copy", async ({
  page,
  context,
  browser,
  e2eWorkerDb,
}) => {
  const admin = createSupabaseAdminClient();
  const { workspaceSlug, primaryUser } = e2eWorkerDb;
  const ids: string[] = [];
  try {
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
    ids.push(original);
    const other = await browser.newContext({
      baseURL: new URL(page.url()).origin,
      storageState: await context.storageState(),
    });
    try {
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
            return JSON.stringify(
              await readDraft({ admin, dataPageId: original }),
            );
          },
          { timeout: LONG_WAIT },
        )
        .toContain("First version");
      await second.getByLabel("Page content").click();
      await expect(second.getByLabel("Page content")).toBeFocused();
      await second.clock.install();
      await second.clock.pauseAt(
        await second.evaluate(() => {
          return Date.now() + 1000;
        }),
      );
      await second.keyboard.type("Second version before closing");
      const closingRequest = second.waitForRequest((request) => {
        return (
          request.url().endsWith("/rpc/rpc_data_pages__save_draft") &&
          request.method() === "POST"
        );
      });
      const warning = second.waitForEvent("dialog");
      await second.close({ runBeforeUnload: true });
      const dialog = await warning;
      expect(dialog.type()).toBe("beforeunload");
      await dialog.dismiss();
      expect((await closingRequest).postDataJSON()).toMatchObject({
        p_expected_revision: 1,
      });
      expect(second.isClosed()).toBe(false);
      await expect(second.getByLabel("Page content")).toHaveText(
        "Second version before closing",
      );
      await second.clock.resume();
      const band = second.getByRole("alert");
      await expect(band).toBeVisible({ timeout: LONG_WAIT });
      await band.getByRole("button", { name: "Keep mine as a copy" }).click();
      await expect(second).not.toHaveURL(page.url(), { timeout: LONG_WAIT });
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
      ).toContain("Second version before closing");
      await expect(second.getByLabel("Page content")).toHaveText(
        "Second version before closing",
      );
      await second.reload();
      await expect(second.getByLabel("Page content")).toHaveText(
        "Second version before closing",
        { timeout: LONG_WAIT },
      );
    } finally {
      await other.close();
    }
  } finally {
    await deleteDataPagesByIds({ admin, dataPageIds: ids });
  }
});
