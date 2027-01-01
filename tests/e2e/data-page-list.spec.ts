import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import {
  BODY,
  arrowDownTo,
  changeType,
  copyFromList,
  deletePages,
  DONOR_REPORT,
  expect,
  expectDraftContains,
  expectPicture,
  expectSaved,
  expectSavedDraftTitle,
  filterToDonorReports,
  insertAtParagraphEnd,
  LOGO_ALT,
  openEditorInNewTab,
  openPageRow,
  pageMenuTrigger,
  pageRow,
  PICTURE_ALT,
  readListPageFacts,
  readPageType,
  recordDraftRecovery,
  seedCloudDataset,
  seedDraft,
  seedIllustratedReport,
  signInToList,
  test,
} from "./data-page-list.fixtures";
import { expectOfflineGadgets } from "./data-page-list.offline";
import { createDataPageWithDataVizBlock } from "./helpers/createDataPageWithDataVizBlock";
import { readDraft } from "./helpers/dataPageHelpers";
import { openDashboards } from "./helpers/dataPagePictureEditorHelpers";
import { submitSignInForm } from "./helpers/auth";
import {
  createE2ESupabaseViewerClient,
  getSupabaseAnonKeyFromEnv,
  getSupabaseUrlFromEnv,
} from "./helpers/supabase";
import { tabTo } from "./helpers/tabTo";
import { MEDIUM_WAIT } from "./helpers/timeouts";
import type { Route } from "@playwright/test";

/** Covers the page list through its menu, editor, URL and offline reads. */

test("a copy keeps the picture, dataset restriction and type", async ({
  page,
  e2eWorkerDb,
  listFixtures,
}) => {
  const title = "Clinic donor report";
  const original = await seedIllustratedReport(listFixtures, title);
  await seedDraft(listFixtures, { title: "Notes about the clinics", type: "article" });
  const dataset = await seedCloudDataset(listFixtures, "Clinic donations");
  await listFixtures.admin.from("dataset_columns").insert({
    dataset_id: dataset,
    workspace_id: listFixtures.workspaceId,
    name: "donation_amount",
    original_name: "donation_amount",
    original_data_type: "INTEGER",
    detected_data_type: "INTEGER",
    data_type: "bigint",
    column_idx: 0,
  }).throwOnError();
  const settings = {
    version: 1,
    slices: {
      [dataset]: { mode: "custom", columns: ["donation_amount"], rowFilters: [] },
    },
  };
  await listFixtures.admin.from("data_pages__publish_settings").insert({
    data_page_id: original,
    settings,
  }).throwOnError();

  await signInToList(page, listFixtures, e2eWorkerDb.primaryUser);
  await filterToDonorReports(page);
  const filteredUrl = page.url();
  const copy = await copyFromList(page, listFixtures, title);
  const copyTitle = `${title} (copy)`;
  const titleField = page.getByLabel("Page title");
  await expect(titleField).toHaveValue(copyTitle, { timeout: MEDIUM_WAIT });
  await expect(titleField).toBeFocused();
  await page.keyboard.type(" revised");
  await expect(titleField).toHaveValue(`${copyTitle} revised`);
  await expectPicture(page, PICTURE_ALT);
  const { data: copied } = await listFixtures.admin
    .from("data_pages__publish_settings").select("settings")
    .eq("data_page_id", copy).single().throwOnError();
  expect(copied.settings).toEqual(settings);
  await expectSavedDraftTitle(listFixtures, copy, `${copyTitle} revised`);

  await page.goBack();
  await expect(page).toHaveURL(filteredUrl);
  await expect(page.getByRole("combobox", { name: "Type", exact: true }))
    .toHaveValue(/^Donor report \(/);
  await expect(pageRow(page, `${copyTitle} revised`).getByRole("cell", { name: DONOR_REPORT, exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Notes about the clinics" })).toHaveCount(0);
});

test("copies keep their picture, text and legacy charts after the originals are deleted", async ({
  page,
  e2eWorkerDb,
  listFixtures,
}) => {
  const title = "Clinic outreach";
  const legacyTitle = "Legacy clinic dashboard";
  const original = await seedIllustratedReport(listFixtures, title);
  const legacyId = await createDataPageWithDataVizBlock({
    ...listFixtures,
    name: legacyTitle,
    rawSql: "SELECT 'North Clinic' AS clinic, 7 AS donations",
    vizConfig: { vizType: "bar", xAxisKey: "clinic", yAxisKey: "donations", withLegend: false },
    additionalBlocks: [{
      rawSql: "SELECT 'South Clinic' AS clinic, 11 AS visits",
      vizConfig: { vizType: "bar", xAxisKey: "clinic", yAxisKey: "visits", withLegend: false },
    }],
  });
  listFixtures.pageIds.add(legacyId);

  await signInToList(page, listFixtures, e2eWorkerDb.primaryUser);
  const copy = await copyFromList(page, listFixtures, title);
  await expectPicture(page, PICTURE_ALT);
  await deletePages(listFixtures, [original]);
  expect(await readListPageFacts(listFixtures, [original])).toEqual([]);
  await openEditorInNewTab(page, listFixtures, copy, async (reopened) => {
    await expect(reopened.getByLabel("Page content")).toContainText(BODY);
    await expectPicture(reopened, PICTURE_ALT);
  });

  await openDashboards(page);
  await copyFromList(page, listFixtures, legacyTitle);
  await openDashboards(page);
  await openPageRow(page, legacyTitle);
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("dialog", { name: "Delete dashboard?" })
    .getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("link", { name: legacyTitle, exact: true })).toHaveCount(0);
  await openPageRow(page, `${legacyTitle} (copy)`);
  const legacyCanvas = page.locator("iframe").first().contentFrame();
  await expect(legacyCanvas.getByRole("img", { name: /North Clinic, donations: 7/i }))
    .toBeVisible({ timeout: MEDIUM_WAIT });
  await expect(legacyCanvas.getByRole("img", { name: /South Clinic, visits: 11/i }))
    .toBeVisible({ timeout: MEDIUM_WAIT });
});

test("the list changes the label while an open editor recovers a lost save reply", async ({
  page,
  e2eWorkerDb,
  listFixtures,
}) => {
  const title = "Clinic report in two tabs";
  const id = await seedIllustratedReport(listFixtures, title, true);
  await seedDraft(listFixtures, { title: "Another dashboard", type: "dashboard" });
  const before = await readDraft({ admin: listFixtures.admin, dataPageId: id });
  await signInToList(page, listFixtures, e2eWorkerDb.primaryUser);
  await changeType(page, title, "Article or blog post");
  expect(await readPageType(listFixtures, id)).toBe("article");
  await openPageRow(page, title);
  await expect(page.getByLabel("Page content")).toContainText(BODY);
  await expect(page.locator("[data-page-width]")).toHaveAttribute("data-page-width", "narrow");
  await expectPicture(page, LOGO_ALT);
  await expectPicture(page, PICTURE_ALT);
  expect(await readDraft({ admin: listFixtures.admin, dataPageId: id })).toEqual(before);

  await openEditorInNewTab(page, listFixtures, id, async (editor) => {
    const lostSave = Promise.withResolvers<number>();
    let blockNetwork = false;
    const dropReply = async (route: Route) => {
      if (blockNetwork) {
        await route.abort("failed");
      } else if (route.request().url().endsWith("/rpc/rpc_data_pages__save_draft")) {
        blockNetwork = true;
        const stored = await route.fetch();
        await route.abort("failed");
        lostSave.resolve(stored.status());
      } else {
        await route.fallback();
      }
    };
    await editor.route("**/*", dropReply);
    const content = editor.getByLabel("Page content");
    const firstEdit = "The reply was lost.";
    const secondEdit = "Work continued.";
    const attachRecoveryTrace = await recordDraftRecovery(editor, secondEdit);
    await insertAtParagraphEnd(content.getByText(BODY, { exact: true }), ` ${firstEdit}`);
    await expect(content).toContainText(firstEdit);
    expect(await lostSave.promise).toBe(200);
    await expect(editor.getByRole("paragraph").filter({ hasText: /^Not saved yet$/ })).toBeVisible();

    await page.bringToFront();
    await openDashboards(page);
    await changeType(page, title, "Dashboard");
    await editor.bringToFront();
    await editor.unroute("**/*", dropReply);
    await insertAtParagraphEnd(content.getByText(firstEdit), ` ${secondEdit}`);
    await expect(content).toContainText(firstEdit);
    await expect(content).toContainText(secondEdit);
    try {
      await expectSaved(editor);
      await expectDraftContains(listFixtures, id, [firstEdit, secondEdit]);
      await expect(editor.getByText(/changed in another tab or on another device/)).toHaveCount(0);
      expect(await editor.locator("html").getAttribute("data-list-test-conflict")).toBeNull();
    } catch (error) {
      await attachRecoveryTrace();
      throw error;
    }
    expect(await readPageType(listFixtures, id)).toBe("dashboard");
  });
});

test("a shared viewer cannot copy the page or change its type", async ({
  page,
  request,
  e2eWorkerDb,
  e2eViewerMembership,
  listFixtures,
}) => {
  const title = "A report shared with a viewer";
  const id = await seedDraft(listFixtures, { title, type: "donor_report", published: true });
  const { admin, workspaceId } = listFixtures;
  const { viewerUserId } = e2eViewerMembership;
  await admin.from("data_pages").update({ is_restricted: true }).eq("id", id).throwOnError();
  await admin.from("resource_shares").insert({
    resource_type: "data_page",
    resource_id: id,
    workspace_id: workspaceId,
    principal_type: "user",
    principal_id: viewerUserId,
    role: "viewer",
  }).throwOnError();

  try {
    await signInToList(page, listFixtures, e2eWorkerDb.secondaryUser);
    await pageMenuTrigger(page, title).click();
    const menu = page.getByRole("menu");
    await expect(menu.getByText("You can view this page, not change it")).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Open", exact: true })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Make a copy" })).toHaveCount(0);
    await expect(menu.getByRole("menuitem", { name: "Change type" })).toHaveCount(0);

    const client = await createE2ESupabaseViewerClient(e2eWorkerDb.secondaryUser);
    const { data: { session } } = await client.auth.getSession();
    if (!session) {
      throw new Error("Missing viewer session");
    }
    expect(session.user.id).toBe(viewerUserId);
    const headers = {
      apikey: getSupabaseAnonKeyFromEnv(),
      Authorization: `Bearer ${session.access_token}`,
    };
    const baseUrl = `${getSupabaseUrlFromEnv()}/rest/v1`;
    const copy = await request.post(`${baseUrl}/rpc/rpc_data_pages__create_copy`, {
      headers,
      data: { p_source_data_page_id: id, p_name: "Forbidden copy", p_document: DataPageDocument.makeEmpty() },
    });
    expect(copy.status()).toBe(403);
    const edit = await request.patch(`${baseUrl}/data_pages?id=eq.${id}&select=id,page_type`, {
      headers: { ...headers, Prefer: "return=representation" },
      data: { page_type: "article" },
    });
    expect(edit.status()).toBe(200);
    expect(await edit.json()).toEqual([]);
    const { data: original } = await admin.from("data_pages").select("page_type").eq("id", id).single().throwOnError();
    expect(original.page_type).toBe("donor_report");
  } finally {
    await admin.from("resource_shares").delete()
      .eq("resource_type", "data_page").eq("resource_id", id)
      .eq("principal_type", "user").eq("principal_id", viewerUserId).throwOnError();
  }
});

test("the type filter and title order survive opening a page and going back", async ({
  page,
  e2eWorkerDb,
  listFixtures,
}) => {
  await seedDraft(listFixtures, { title: "Zulu report", type: "donor_report" });
  await seedDraft(listFixtures, { title: "Alpha report", type: "donor_report" });
  await seedDraft(listFixtures, { title: "Beta article", type: "article" });
  await signInToList(page, listFixtures, e2eWorkerDb.primaryUser);
  await filterToDonorReports(page);
  const table = page.getByRole("table");
  const titleHeader = table.getByRole("columnheader", { name: "Title" });
  await titleHeader.getByRole("button", { name: /^Title/ }).click();
  await expect(titleHeader).toHaveAttribute("aria-sort", "ascending");
  await expect(table.getByRole("link")).toHaveText(["Alpha report", "Zulu report"]);
  const filteredUrl = page.url();
  const readSearch = () => Object.fromEntries(new URL(page.url()).searchParams);
  const expectedSearch = { type: "donor_report", sort: "title", order: "asc" };
  expect(readSearch()).toMatchObject(expectedSearch);
  await openPageRow(page, "Alpha report");
  await expect(page.getByLabel("Page title")).toHaveValue("Alpha report");
  await page.goBack();
  await expect(page).toHaveURL(filteredUrl);
  expect(readSearch()).toMatchObject(expectedSearch);
  await expect(page.getByRole("combobox", { name: "Type", exact: true })).toHaveValue("Donor report (2)");
  await expect(titleHeader).toHaveAttribute("aria-sort", "ascending");
  await expect(table.getByRole("link")).toHaveText(["Alpha report", "Zulu report"]);
});

test("draft-only title and body saves move their pages to the top with today's date", async ({
  page,
  e2eWorkerDb,
  listFixtures,
}) => {
  const publishedTitle = "Published clinic report";
  const olderTitle = "Older unpublished report";
  const published = await seedDraft(listFixtures, { title: publishedTitle, published: true });
  const older = await seedDraft(listFixtures, { title: olderTitle });
  await seedDraft(listFixtures, { title: "Newer unpublished report" });
  const initialPageFacts = await readListPageFacts(listFixtures, [published, older]);
  expect(initialPageFacts).toContainEqual(expect.objectContaining({ id: published, name: publishedTitle }));
  await signInToList(page, listFixtures, e2eWorkerDb.primaryUser);
  const table = page.getByRole("table");
  const editedHeader = table.getByRole("columnheader", { name: "Last edited" });
  await editedHeader.getByRole("button", { name: /^Last edited/ }).click();
  await expect(editedHeader).toHaveAttribute("aria-sort", "descending");
  await expect(table.getByRole("link")).toHaveText(["Newer unpublished report", olderTitle, publishedTitle]);

  await openPageRow(page, publishedTitle);
  const newTitle = "Working title for the clinic report";
  await page.getByLabel("Page title").fill(newTitle);
  await page.getByLabel("Page title").press("Tab");
  await expectSavedDraftTitle(listFixtures, published, newTitle);
  await expectSaved(page);
  expect(await readListPageFacts(listFixtures, [published, older])).toEqual(initialPageFacts);
  await page.goBack();
  await expect(table.getByRole("link").first()).toHaveText(newTitle);
  await expect(pageRow(page, newTitle).getByRole("cell", { name: "Today", exact: true })).toBeVisible();
  await expect(pageRow(page, newTitle).getByRole("cell", { name: "Published to workspace" })).toBeVisible();

  await openPageRow(page, olderTitle);
  await page.getByLabel("Page content").click();
  await page.keyboard.insertText("A sentence added to the older draft.");
  await expectDraftContains(listFixtures, older, ["A sentence added to the older draft."]);
  await expectSaved(page);
  expect(await readListPageFacts(listFixtures, [published, older])).toEqual(initialPageFacts);
  await page.goBack();
  await expect(table.getByRole("link").first()).toHaveText(olderTitle);
  await expect(pageRow(page, olderTitle).getByRole("cell", { name: "Today", exact: true })).toBeVisible();
});

test("the 375-pixel Arabic list accepts a type change by keyboard", async ({
  browserName,
  page,
  e2eWorkerDb,
  listFixtures,
}) => {
  const title = "تقرير العيادة";
  const id = await seedDraft(listFixtures, { title, type: "donor_report" });
  await seedDraft(listFixtures, { title: "صفحة أخرى", type: "blank" });
  await page.setViewportSize({ width: 375, height: 800 });
  await page.addInitScript((workspaceId) => {
    localStorage.setItem(`avandar:workspace-language:${workspaceId}`, "ar");
  }, listFixtures.workspaceId);
  const listPath = `/${listFixtures.workspaceSlug}/dashboards`;
  await page.goto(`/signin?redirect=${encodeURIComponent(listPath)}`);
  await submitSignInForm(page, e2eWorkerDb.primaryUser);
  await expect(page).toHaveURL((url) => url.pathname === listPath);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  const keyboardTab = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
  const trigger = pageRow(page, title).getByRole("button", { name: /المزيد من الخيارات/ });
  await tabTo({ control: trigger, tabKey: keyboardTab });
  await page.keyboard.press("Enter");

  const typeMenu = page.getByRole("menuitem", { name: "تغيير النوع" });
  await expect(typeMenu).toBeEnabled();
  await arrowDownTo(typeMenu);
  await page.keyboard.press("ArrowLeft");
  const article = page.getByRole("menuitemradio", { name: "مقالة أو تدوينة" });
  await arrowDownTo(article);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: /تغيّر النوع إلى.*مقالة أو تدوينة/ })).toHaveCount(1);
  expect(await readPageType(listFixtures, id)).toBe("article");
});

test("an offline-ready page draws its chart, number and filter with data requests blocked", async ({
  baseURL,
  browser,
  page,
  e2eWorkerDb,
  listFixtures,
}) => {
  await expectOfflineGadgets({ baseURL, browser, page, e2eWorkerDb, listFixtures });
});
