import { expect, test } from "./fixtures/e2e.fixture";
import { test as viewerTest } from "./fixtures/e2eWithGlobalViewerMembership.fixture";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createE2ESupabaseViewerClient, getSupabaseAnonKeyFromEnv, getSupabaseUrlFromEnv } from "./helpers/supabase";
import { provisionFreshE2EWorkspaceForOwner, purgeE2EWorkspacesForOwner } from "./setup/e2eTestWorkspaceLifecycle";
import { submitSignInForm } from "./helpers/auth";
import { dismissBillingModalIfVisible } from "./helpers/dismissBillingModal";
import { readDraft, seedDataPageWithDraft } from "./helpers/dataPageHelpers";
import { parseDataPageIdFromEditorUrl } from "./helpers/parseDataPageIdFromEditorUrl";
import { deleteDataPagesByIds } from "./helpers/seedDataPage";
import { createSupabaseAdminClient, getWorkspaceIdBySlug } from "./helpers/supabaseAdminClient";
import { LONG_WAIT } from "./helpers/timeouts";
import type { Page } from "@playwright/test";

async function _signInToWorkspace(
  page: Page,
  options: Readonly<{ email: string; password: string; workspaceSlug: string }>,
): Promise<void> {
  const workspacePath = `/${options.workspaceSlug}`;
  await page.goto(`/signin?redirect=${encodeURIComponent(workspacePath)}`, {
    waitUntil: "domcontentloaded",
  });
  await submitSignInForm(page, options);
  await expect(page).toHaveURL((url) => url.pathname === workspacePath, { timeout: LONG_WAIT });
  await dismissBillingModalIfVisible(page);
}

test("a created page keeps its title and text after reloading", async ({ page, e2eWorkerDb }) => {
  const admin = createSupabaseAdminClient();
  const { workspaceSlug, primaryUser } = e2eWorkerDb;
  const ids: string[] = [];
  try {
    await _signInToWorkspace(page, { ...primaryUser, workspaceSlug });
    await page.getByRole("link", { name: "Dashboards" }).click();
    await page.getByRole("button", { name: "Create a dashboard" }).first().click();
    await expect(page).toHaveURL(new RegExp(`/${workspaceSlug}/dashboards/edit/`), { timeout: LONG_WAIT });
    const id = parseDataPageIdFromEditorUrl(page.url());
    if (!id) throw new Error("No page id in editor URL");
    ids.push(id);
    await page.getByLabel("Page title").fill("County report");
    await page.getByLabel("Page title").press("Enter");
    await page.keyboard.type("Cases fell this month.");
    await expect.poll(async () => JSON.stringify(await readDraft({ admin, dataPageId: id })), { timeout: LONG_WAIT }).toContain("County report");
    await expect.poll(async () => JSON.stringify(await readDraft({ admin, dataPageId: id })), { timeout: LONG_WAIT }).toContain("Cases fell this month.");
    await expect(page.getByRole("paragraph").filter({ hasText: /^Saved$/ })).toBeVisible({ timeout: LONG_WAIT });
    await page.reload();
    await expect(page.getByLabel("Page title")).toHaveValue("County report");
    await expect(page.getByLabel("Page content")).toContainText("Cases fell this month.");
    await page.getByRole("link", { name: "Dashboards" }).click();
    await expect(page.getByText("County report", { exact: true })).toBeVisible();
  } finally {
    await deleteDataPagesByIds({ admin, dataPageIds: ids });
  }
});

test("an offline edit can be saved after reconnecting", async ({ page, context, e2eWorkerDb }) => {
  const admin = createSupabaseAdminClient();
  const { workspaceSlug, primaryUser } = e2eWorkerDb;
  const ids: string[] = [];
  try {
    await _signInToWorkspace(page, { ...primaryUser, workspaceSlug });
    await page.getByRole("link", { name: "Dashboards" }).click();
    await page.getByRole("button", { name: "Create a dashboard" }).first().click();
    await expect(page.getByLabel("Page title")).toBeVisible({ timeout: LONG_WAIT });
    const id = parseDataPageIdFromEditorUrl(page.url());
    if (!id) throw new Error("No page id in editor URL");
    ids.push(id);
    await context.setOffline(true);
    await page.getByLabel("Page content").click();
    await page.keyboard.type("An offline note.");
    await expect(page.getByRole("paragraph").filter({ hasText: /^Not saved yet$/ })).toBeVisible({ timeout: LONG_WAIT });
    await page.getByRole("button", { name: "Try again" }).click();
    await context.setOffline(false);
    await expect(page.getByRole("paragraph").filter({ hasText: /^Saved$/ })).toBeVisible({ timeout: LONG_WAIT });
    await expect.poll(async () => JSON.stringify(await readDraft({ admin, dataPageId: id })), { timeout: LONG_WAIT }).toContain("An offline note.");
  } finally {
    await context.setOffline(false);
    await deleteDataPagesByIds({ admin, dataPageIds: ids });
  }
});

for (const choice of ["copy", "show theirs", "keyboard", "Spanish locale", "Arabic locale"] as const) {
  test(`a conflicting edit survives the ${choice} flow`, async ({ page, context, browser, browserName, e2eWorkerDb }) => {
  const admin = createSupabaseAdminClient();
  const { workspaceSlug, primaryUser } = e2eWorkerDb;
  const ids: string[] = [];
  try {
    await _signInToWorkspace(page, { ...primaryUser, workspaceSlug });
    await page.getByRole("link", { name: "Dashboards" }).click();
    await page.getByRole("button", { name: "Create a dashboard" }).first().click();
    await expect(page.getByLabel("Page content")).toBeVisible({ timeout: LONG_WAIT });
    const original = parseDataPageIdFromEditorUrl(page.url());
    if (!original) throw new Error("No page id in editor URL");
    ids.push(original);
    const other = await browser.newContext({ baseURL: new URL(page.url()).origin, storageState: await context.storageState() });
    try {
      const second = await other.newPage();
      await second.goto(page.url());
      await expect(second.getByLabel("Page content")).toBeVisible({ timeout: LONG_WAIT });
      await page.getByLabel("Page content").click();
      await page.keyboard.type("First version");
      await expect.poll(async () => JSON.stringify(await readDraft({ admin, dataPageId: original })), { timeout: LONG_WAIT }).toContain("First version");
      await second.getByLabel("Page content").click();
      await second.keyboard.type("Second version");
      const band = second.getByRole("alert");
      await expect(band).toBeVisible({ timeout: LONG_WAIT });
      await expect(second.getByLabel("Page content")).toContainText("Second version");
      const locale = choice === "Spanish locale"
        ? { code: "es", direction: "ltr", content: "Contenido de la página", copy: "Conservar la mía como copia" }
        : choice === "Arabic locale"
          ? { code: "ar", direction: "rtl", content: "محتوى الصفحة", copy: "الاحتفاظ بإصداري كنسخة" }
          : undefined;
      if (choice === "show theirs") {
        await band.getByRole("button", { name: "Show their version" }).click();
        await expect(second.getByLabel("Page content")).toContainText("First version");
        await expect(second.getByText("This is the newer version. Yours is still here.")).toBeVisible();
        await second.getByRole("link", { name: "Dashboards" }).click();
        await second.getByRole("dialog").getByRole("button", { name: "Stay" }).click();
        await second.getByRole("button", { name: "Keep mine as a copy" }).click();
      } else if (choice === "keyboard") {
        await expect(band).toBeFocused();
        const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
        await second.keyboard.press(tab);
        await expect(band.getByRole("button", { name: "Show their version" })).toBeFocused();
        await second.keyboard.press(tab);
        await expect(band.getByRole("button", { name: "Keep mine as a copy" })).toBeFocused();
        await second.keyboard.press("Enter");
      } else if (locale) {
        await band.getByRole("button", { name: "Show their version" }).click();
        await expect(second.getByLabel("Page content")).toContainText("First version");
        // This tab shares localStorage with the editor. Choosing a language
        // sends the browser's native storage event to the still-open page.
        const settings = await other.newPage();
        await settings.goto(`/${workspaceSlug}/settings/language`);
        const language = settings.getByRole("radio", { name: locale.code === "es" ? /Spanish/ : /Arabic/ });
        await language.check();
        await expect(language).toBeChecked();
        await expect(second.locator("html")).toHaveAttribute("lang", locale.code);
        await expect(second.locator("html")).toHaveAttribute("dir", locale.direction);
        await expect(second.getByLabel(locale.content)).toContainText("First version");
        await expect(second.getByLabel(locale.content)).toHaveCSS("direction", locale.direction);
        const keepCopy = second.getByRole("button", { name: locale.copy });
        await expect(keepCopy).toBeVisible();
        await keepCopy.click();
      } else {
        await band.getByRole("button", { name: "Keep mine as a copy" }).click();
      }
      await expect(second).not.toHaveURL(page.url(), { timeout: LONG_WAIT });
      const copy = parseDataPageIdFromEditorUrl(second.url());
      if (!copy) throw new Error("No copy id in editor URL");
      ids.push(copy);
      expect(JSON.stringify(await readDraft({ admin, dataPageId: original }))).toContain("First version");
      expect(JSON.stringify(await readDraft({ admin, dataPageId: copy }))).toContain("Second version");
      if (locale) {
        await expect(second.getByLabel(locale.content)).toContainText("Second version");
        await second.reload();
        await expect(second.getByLabel(locale.content)).toContainText("Second version");
      }
      if (choice === "keyboard") {
        await expect(second.getByLabel("Page title")).toBeFocused();
        await second.keyboard.press("Enter");
        await expect(second.getByLabel("Page content")).toBeFocused();
        await second.keyboard.type("typed in copy ");
        await expect(second.getByLabel("Page content")).toContainText("typed in copy");
        await expect.poll(async () => JSON.stringify(await readDraft({ admin, dataPageId: copy })), { timeout: LONG_WAIT }).toContain("typed in copy");
      }
    } finally {
      await other.close();
    }
  } finally {
    await deleteDataPagesByIds({ admin, dataPageIds: ids });
  }
  });
}

test("a page keeps text typed just before its tab closes", async ({ page, e2eWorkerDb }) => {
  const admin = createSupabaseAdminClient();
  const { workspaceSlug, primaryUser } = e2eWorkerDb;
  const ids: string[] = [];
  try {
    await _signInToWorkspace(page, { ...primaryUser, workspaceSlug });
    await page.getByRole("link", { name: "Dashboards" }).click();
    await page.getByRole("button", { name: "Create a dashboard" }).first().click();
    await expect(page.getByLabel("Page content")).toBeVisible({ timeout: LONG_WAIT });
    const id = parseDataPageIdFromEditorUrl(page.url());
    if (!id) throw new Error("No page id in editor URL");
    ids.push(id);
    await expect(page.getByLabel("Page title")).toBeFocused();
    await page.getByLabel("Page content").click();
    await expect(page.getByLabel("Page content")).toBeFocused();
    // Hold the ordinary debounce while the real browser closes the tab.
    await page.clock.install();
    const pauseAt = await page.evaluate(() => Date.now() + 1000);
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
    await expect.poll(async () => JSON.stringify(await readDraft({ admin, dataPageId: id })), { timeout: LONG_WAIT }).toContain("Last words");
  } finally {
    await deleteDataPagesByIds({ admin, dataPageIds: ids });
  }
});

test("Stay keeps a competing edit typed just before closing available as a saved copy", async ({ page, context, browser, e2eWorkerDb }) => {
  const admin = createSupabaseAdminClient();
  const { workspaceSlug, primaryUser } = e2eWorkerDb;
  const ids: string[] = [];
  try {
    await _signInToWorkspace(page, { ...primaryUser, workspaceSlug });
    await page.getByRole("link", { name: "Dashboards" }).click();
    await page.getByRole("button", { name: "Create a dashboard" }).first().click();
    await expect(page.getByLabel("Page content")).toBeVisible({ timeout: LONG_WAIT });
    const original = parseDataPageIdFromEditorUrl(page.url());
    if (!original) {
      throw new Error("No page id in editor URL");
    }
    ids.push(original);
    const other = await browser.newContext({ baseURL: new URL(page.url()).origin, storageState: await context.storageState() });
    try {
      const second = await other.newPage();
      await second.goto(page.url());
      await expect(second.getByLabel("Page content")).toBeVisible({ timeout: LONG_WAIT });
      await page.getByLabel("Page content").click();
      await page.keyboard.type("First version");
      await expect.poll(async () => JSON.stringify(await readDraft({ admin, dataPageId: original })), { timeout: LONG_WAIT }).toContain("First version");
      await second.getByLabel("Page content").click();
      await expect(second.getByLabel("Page content")).toBeFocused();
      await second.clock.install();
      await second.clock.pauseAt(await second.evaluate(() => Date.now() + 1000));
      await second.keyboard.type("Second version before closing");
      const closingRequest = second.waitForRequest((request) => request.url().endsWith("/rpc/rpc_data_pages__save_draft") && request.method() === "POST");
      const warning = second.waitForEvent("dialog");
      await second.close({ runBeforeUnload: true });
      const dialog = await warning;
      expect(dialog.type()).toBe("beforeunload");
      await dialog.dismiss();
      expect((await closingRequest).postDataJSON()).toMatchObject({ p_expected_revision: 1 });
      expect(second.isClosed()).toBe(false);
      await expect(second.getByLabel("Page content")).toHaveText("Second version before closing");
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
      expect(JSON.stringify(await readDraft({ admin, dataPageId: original }))).toContain("First version");
      expect(JSON.stringify(await readDraft({ admin, dataPageId: copy }))).toContain("Second version before closing");
      await expect(second.getByLabel("Page content")).toHaveText("Second version before closing");
      await second.reload();
      await expect(second.getByLabel("Page content")).toHaveText("Second version before closing");
    } finally {
      await other.close();
    }
  } finally {
    await deleteDataPagesByIds({ admin, dataPageIds: ids });
  }
});

test("a member of another workspace cannot read or change a private draft", async ({ e2eWorkerDb }) => {
  const admin = createSupabaseAdminClient();
  const { workspaceSlug, primaryUser, secondaryUser } = e2eWorkerDb;
  const otherSlug = `${workspaceSlug}-other`;
  const workspaceId = await getWorkspaceIdBySlug({ supabaseAdminClient: admin, slug: workspaceSlug });
  const document = DataPageDocument.makeEmpty();
  const id = await seedDataPageWithDraft({ admin, workspaceId, ownerEmail: primaryUser.email, document });
  try {
    await provisionFreshE2EWorkspaceForOwner({ ownerEmail: secondaryUser.email, workspaceSlug: otherSlug });
    const client = await createE2ESupabaseViewerClient(secondaryUser);
    const { data: { session } } = await client.auth.getSession();
    if (!session) throw new Error("Missing outsider session");
    await assertDraftDenied({ id, document, token: session.access_token });
    await assertDraftDenied({ id, document });
  } finally {
    await deleteDataPagesByIds({ admin, dataPageIds: [id] });
    await purgeE2EWorkspacesForOwner({ supabaseAdminClient: admin, ownerEmail: secondaryUser.email, workspaceSlug: otherSlug });
  }
});

viewerTest("a viewer with a share cannot read or change the draft", async ({ e2eWorkerDb, e2eViewerMembership }) => {
  const admin = createSupabaseAdminClient();
  const document = DataPageDocument.makeEmpty();
  const id = await seedDataPageWithDraft({ admin, workspaceId: e2eViewerMembership.workspaceId, ownerEmail: e2eWorkerDb.primaryUser.email, document });
  try {
    const { error } = await admin.from("resource_shares").insert({ resource_type: "data_page", resource_id: id, workspace_id: e2eViewerMembership.workspaceId, principal_type: "user", principal_id: e2eViewerMembership.viewerUserId, role: "viewer" });
    if (error) throw error;
    const client = await createE2ESupabaseViewerClient(e2eWorkerDb.secondaryUser);
    const { data: { session } } = await client.auth.getSession();
    if (!session) throw new Error("Missing viewer session");
    await assertDraftDenied({ id, document, token: session.access_token });
  } finally {
    await admin.from("resource_shares").delete().eq("resource_type", "data_page").eq("resource_id", id).eq("principal_id", e2eViewerMembership.viewerUserId);
    await deleteDataPagesByIds({ admin, dataPageIds: [id] });
  }
});

async function assertDraftDenied(options: Readonly<{ id: string; document: DataPageDocument.T; token?: string }>): Promise<void> {
  const base = `${getSupabaseUrlFromEnv()}/rest/v1`;
  const headers: Record<string, string> = { apikey: getSupabaseAnonKeyFromEnv(), "Content-Type": "application/json" };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  const get = await fetch(`${base}/data_pages__drafts?data_page_id=eq.${options.id}`, { headers });
  expect(get.status).toBe(options.token ? 200 : 401);
  if (options.token) expect(await get.json()).toEqual([]);
  for (const [rpc, body] of [
    ["rpc_data_pages__save_draft", { p_data_page_id: options.id, p_expected_revision: 1, p_document: DataPageDocument.toJson(options.document) }],
    ["rpc_data_pages__create_copy", { p_source_data_page_id: options.id, p_name: "copy", p_document: DataPageDocument.toJson(options.document) }],
  ] as const) {
    const response = await fetch(`${base}/rpc/${rpc}`, { method: "POST", headers, body: JSON.stringify(body) });
    expect(response.status, rpc).toBe(options.token ? 403 : 401);
  }
}
