import "./data-page-list.copy.cases";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import {
  expect,
  expectDraftContains,
  expectSavedDraftTitle,
  readListPageFacts,
  readPageType,
  seedDraft,
  test,
} from "./data-page-list.fixtures";
import { expectOfflineGadgets } from "./data-page-list.offline";
import {
  arrowDownTo,
  expectSaved,
  filterToDonorReports,
  openPageRow,
  pageMenuTrigger,
  pageRow,
  signInToList,
} from "./data-page-list.ui";
import { submitSignInForm } from "./helpers/auth";
import {
  createE2ESupabaseViewerClient,
  getSupabaseAnonKeyFromEnv,
  getSupabaseUrlFromEnv,
} from "./helpers/supabase";
import { tabTo } from "./helpers/tabTo";

test("a shared viewer cannot copy the page or change its type", async ({
  page,
  request,
  e2eWorkerDb,
  e2eViewerMembership,
  listFixtures,
}) => {
  const title = "A report shared with a viewer";
  const id = await seedDraft({
    fixtures: listFixtures,
    seed: {
      title,
      type: "donor_report",
      published: true,
    },
  });
  const { admin, workspaceId } = listFixtures;
  const { viewerUserId } = e2eViewerMembership;
  await admin
    .from("data_pages")
    .update({ is_restricted: true })
    .eq("id", id)
    .throwOnError();
  await admin
    .from("resource_shares")
    .insert({
      resource_type: "data_page",
      resource_id: id,
      workspace_id: workspaceId,
      principal_type: "user",
      principal_id: viewerUserId,
      role: "viewer",
    })
    .throwOnError();

  try {
    await signInToList({
      page,
      fixtures: listFixtures,
      user: e2eWorkerDb.secondaryUser,
    });
    await pageMenuTrigger({ page, title }).click();
    const menu = page.getByRole("menu");
    await expect(
      menu.getByText("You can view this page, not change it"),
    ).toBeVisible();
    await expect(
      menu.getByRole("menuitem", { name: "Open", exact: true }),
    ).toBeVisible();
    await expect(
      menu.getByRole("menuitem", { name: "Make a copy" }),
    ).toHaveCount(0);
    await expect(
      menu.getByRole("menuitem", { name: "Change type" }),
    ).toHaveCount(0);

    const client = await createE2ESupabaseViewerClient(
      e2eWorkerDb.secondaryUser,
    );
    const {
      data: { session },
    } = await client.auth.getSession();
    if (!session) {
      throw new Error("Missing viewer session");
    }
    expect(session.user.id).toBe(viewerUserId);
    const headers = {
      apikey: getSupabaseAnonKeyFromEnv(),
      Authorization: `Bearer ${session.access_token}`,
    };
    const baseUrl = `${getSupabaseUrlFromEnv()}/rest/v1`;
    const copy = await request.post(
      `${baseUrl}/rpc/rpc_data_pages__create_copy`,
      {
        headers,
        data: {
          p_source_data_page_id: id,
          p_name: "Forbidden copy",
          p_document: DataPageDocument.makeEmpty(),
        },
      },
    );
    expect(copy.status()).toBe(403);
    const edit = await request.patch(
      `${baseUrl}/data_pages?id=eq.${id}&select=id,page_type`,
      {
        headers: { ...headers, Prefer: "return=representation" },
        data: { page_type: "article" },
      },
    );
    expect(edit.status()).toBe(200);
    expect(await edit.json()).toEqual([]);
    const { data: original } = await admin
      .from("data_pages")
      .select("page_type")
      .eq("id", id)
      .single()
      .throwOnError();
    expect(original.page_type).toBe("donor_report");
  } finally {
    await admin
      .from("resource_shares")
      .delete()
      .eq("resource_type", "data_page")
      .eq("resource_id", id)
      .eq("principal_type", "user")
      .eq("principal_id", viewerUserId)
      .throwOnError();
  }
});

test("the type filter and title order survive opening a page and going back", async ({
  page,
  e2eWorkerDb,
  listFixtures,
}) => {
  await seedDraft({
    fixtures: listFixtures,
    seed: { title: "Zulu report", type: "donor_report" },
  });
  await seedDraft({
    fixtures: listFixtures,
    seed: {
      title: "Alpha report",
      type: "donor_report",
    },
  });
  await seedDraft({
    fixtures: listFixtures,
    seed: { title: "Beta article", type: "article" },
  });
  await signInToList({
    page,
    fixtures: listFixtures,
    user: e2eWorkerDb.primaryUser,
  });
  await filterToDonorReports(page);
  const table = page.getByRole("table");
  const titleHeader = table.getByRole("columnheader", { name: "Title" });
  await titleHeader.getByRole("button", { name: /^Title/ }).click();
  await expect(titleHeader).toHaveAttribute("aria-sort", "ascending");
  await expect(table.getByRole("link")).toHaveText([
    "Alpha report",
    "Zulu report",
  ]);
  const filteredUrl = page.url();
  const readSearch = () => {
    return Object.fromEntries(new URL(page.url()).searchParams);
  };
  const expectedSearch = { type: "donor_report", sort: "title", order: "asc" };
  expect(readSearch()).toMatchObject(expectedSearch);
  await openPageRow({ page, title: "Alpha report" });
  await expect(page.getByLabel("Page title")).toHaveValue("Alpha report");
  await page.goBack();
  await expect(page).toHaveURL(filteredUrl);
  expect(readSearch()).toMatchObject(expectedSearch);
  await expect(
    page.getByRole("combobox", { name: "Type", exact: true }),
  ).toHaveValue("Donor report (2)");
  await expect(titleHeader).toHaveAttribute("aria-sort", "ascending");
  await expect(table.getByRole("link")).toHaveText([
    "Alpha report",
    "Zulu report",
  ]);
});

test("draft-only title and body saves move their pages to the top with today's date", async ({
  page,
  e2eWorkerDb,
  listFixtures,
}) => {
  const publishedTitle = "Published clinic report";
  const olderTitle = "Older unpublished report";
  const published = await seedDraft({
    fixtures: listFixtures,
    seed: {
      title: publishedTitle,
      published: true,
    },
  });
  const older = await seedDraft({
    fixtures: listFixtures,
    seed: { title: olderTitle },
  });
  await seedDraft({
    fixtures: listFixtures,
    seed: { title: "Newer unpublished report" },
  });
  const initialPageFacts = await readListPageFacts({
    fixtures: listFixtures,
    ids: [published, older],
  });
  expect(initialPageFacts).toContainEqual(
    expect.objectContaining({ id: published, name: publishedTitle }),
  );
  await signInToList({
    page,
    fixtures: listFixtures,
    user: e2eWorkerDb.primaryUser,
  });
  const table = page.getByRole("table");
  const editedHeader = table.getByRole("columnheader", { name: "Last edited" });
  await editedHeader.getByRole("button", { name: /^Last edited/ }).click();
  await expect(editedHeader).toHaveAttribute("aria-sort", "descending");
  await expect(table.getByRole("link")).toHaveText([
    "Newer unpublished report",
    olderTitle,
    publishedTitle,
  ]);

  await openPageRow({ page, title: publishedTitle });
  const newTitle = "Working title for the clinic report";
  await page.getByLabel("Page title").fill(newTitle);
  await page.getByLabel("Page title").press("Tab");
  await expectSavedDraftTitle({
    fixtures: listFixtures,
    dataPageId: published,
    title: newTitle,
  });
  await expectSaved(page);
  expect(
    await readListPageFacts({
      fixtures: listFixtures,
      ids: [published, older],
    }),
  ).toEqual(initialPageFacts);
  await page.goBack();
  await expect(table.getByRole("link").first()).toHaveText(newTitle);
  await expect(
    pageRow({ page, title: newTitle }).getByRole("cell", {
      name: "Today",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    pageRow({ page, title: newTitle }).getByRole("cell", {
      name: "Published to workspace",
    }),
  ).toBeVisible();

  await openPageRow({ page, title: olderTitle });
  await page.getByLabel("Page content").click();
  await page.keyboard.insertText("A sentence added to the older draft.");
  await expectDraftContains({
    fixtures: listFixtures,
    dataPageId: older,
    phrases: ["A sentence added to the older draft."],
  });
  await expectSaved(page);
  expect(
    await readListPageFacts({
      fixtures: listFixtures,
      ids: [published, older],
    }),
  ).toEqual(initialPageFacts);
  await page.goBack();
  await expect(table.getByRole("link").first()).toHaveText(olderTitle);
  await expect(
    pageRow({ page, title: olderTitle }).getByRole("cell", {
      name: "Today",
      exact: true,
    }),
  ).toBeVisible();
});

test("the 375-pixel Arabic list accepts a type change by keyboard", async ({
  browserName,
  page,
  e2eWorkerDb,
  listFixtures,
}) => {
  const title = "تقرير العيادة";
  const id = await seedDraft({
    fixtures: listFixtures,
    seed: { title, type: "donor_report" },
  });
  await seedDraft({
    fixtures: listFixtures,
    seed: { title: "صفحة أخرى", type: "blank" },
  });
  await page.setViewportSize({ width: 375, height: 800 });
  await page.addInitScript((workspaceId) => {
    localStorage.setItem(`avandar:workspace-language:${workspaceId}`, "ar");
  }, listFixtures.workspaceId);
  const listPath = `/${listFixtures.workspaceSlug}/dashboards`;
  await page.goto(`/signin?redirect=${encodeURIComponent(listPath)}`);
  await submitSignInForm(page, e2eWorkerDb.primaryUser);
  await expect(page).toHaveURL((url) => {
    return url.pathname === listPath;
  });
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  const keyboardTab =
    browserName === "webkit" && process.platform === "darwin"
      ? "Alt+Tab"
      : "Tab";
  const trigger = pageRow({ page, title }).getByRole("button", {
    name: /المزيد من الخيارات/,
  });
  await tabTo({ control: trigger, tabKey: keyboardTab });
  await page.keyboard.press("Enter");

  const typeMenu = page.getByRole("menuitem", { name: "تغيير النوع" });
  await expect(typeMenu).toBeEnabled();
  await arrowDownTo(typeMenu);
  await page.keyboard.press("ArrowLeft");
  const article = page.getByRole("menuitemradio", { name: "مقالة أو تدوينة" });
  await arrowDownTo(article);
  await page.keyboard.press("Enter");
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /تغيّر النوع إلى.*مقالة أو تدوينة/ }),
  ).toHaveCount(1);
  expect(await readPageType({ fixtures: listFixtures, id })).toBe("article");
});

test("an offline-ready page draws its chart, number and filter with data requests blocked", async ({
  baseURL,
  browser,
  page,
  e2eWorkerDb,
  listFixtures,
}) => {
  await expectOfflineGadgets({
    baseURL,
    browser,
    page,
    e2eWorkerDb,
    listFixtures,
  });
});
