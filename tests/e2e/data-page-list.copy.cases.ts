import {
  BODY,
  deletePages,
  DONOR_REPORT,
  expect,
  expectDraftContains,
  expectSavedDraftTitle,
  LOGO_ALT,
  PICTURE_ALT,
  readListPageFacts,
  readPageType,
  seedCloudDataset,
  seedDraft,
  seedIllustratedReport,
  test,
} from "./data-page-list.fixtures";
import { recordDraftRecovery } from "./data-page-list.recovery";
import {
  changeType,
  copyFromList,
  expectPicture,
  expectSaved,
  filterToDonorReports,
  insertAtParagraphEnd,
  openEditorInNewTab,
  openPageRow,
  pageRow,
  signInToList,
} from "./data-page-list.ui";
import { createDataPageWithDataVizBlock } from "./helpers/createDataPageWithDataVizBlock";
import { readDraft } from "./helpers/dataPageHelpers";
import { openDashboards } from "./helpers/dataPagePictureEditorHelpers";
import { MEDIUM_WAIT } from "./helpers/timeouts";
import type { Page, Route } from "@playwright/test";

async function _dropNextSaveReply(editor: Page): Promise<{
  lostSave: Promise<number>;
  dropReply: (route: Route) => Promise<void>;
}> {
  const lostSave = Promise.withResolvers<number>();
  let blockNetwork = false;
  const dropReply = async (route: Route) => {
    if (blockNetwork) {
      await route.abort("failed");
    } else if (
      route.request().url().endsWith("/rpc/rpc_data_pages__save_draft")
    ) {
      blockNetwork = true;
      const stored = await route.fetch();
      await route.abort("failed");
      lostSave.resolve(stored.status());
    } else {
      await route.fallback();
    }
  };
  await editor.route("**/*", dropReply);
  return { lostSave: lostSave.promise, dropReply };
}

/** Covers the page list through its menu, editor, URL and offline reads. */

test("a copy keeps the picture, dataset restriction and type", async ({
  page,
  e2eWorkerDb,
  listFixtures,
}) => {
  const title = "Clinic donor report";
  const original = await seedIllustratedReport(listFixtures, title);
  await seedDraft(listFixtures, {
    title: "Notes about the clinics",
    type: "article",
  });
  const dataset = await seedCloudDataset(listFixtures, "Clinic donations");
  await listFixtures.admin
    .from("dataset_columns")
    .insert({
      dataset_id: dataset,
      workspace_id: listFixtures.workspaceId,
      name: "donation_amount",
      original_name: "donation_amount",
      original_data_type: "INTEGER",
      detected_data_type: "INTEGER",
      data_type: "bigint",
      column_idx: 0,
    })
    .throwOnError();
  const settings = {
    version: 1,
    slices: {
      [dataset]: {
        mode: "custom",
        columns: ["donation_amount"],
        rowFilters: [],
      },
    },
  };
  await listFixtures.admin
    .from("data_pages__publish_settings")
    .insert({
      data_page_id: original,
      settings,
    })
    .throwOnError();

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
    .from("data_pages__publish_settings")
    .select("settings")
    .eq("data_page_id", copy)
    .single()
    .throwOnError();
  expect(copied.settings).toEqual(settings);
  await expectSavedDraftTitle(listFixtures, copy, `${copyTitle} revised`);

  await page.goBack();
  await expect(page).toHaveURL(filteredUrl);
  await expect(
    page.getByRole("combobox", { name: "Type", exact: true }),
  ).toHaveValue(/^Donor report \(/);
  await expect(
    pageRow(page, `${copyTitle} revised`).getByRole("cell", {
      name: DONOR_REPORT,
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Notes about the clinics" }),
  ).toHaveCount(0);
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
    vizConfig: {
      vizType: "bar",
      xAxisKey: "clinic",
      yAxisKey: "donations",
      withLegend: false,
    },
    additionalBlocks: [
      {
        rawSql: "SELECT 'South Clinic' AS clinic, 11 AS visits",
        vizConfig: {
          vizType: "bar",
          xAxisKey: "clinic",
          yAxisKey: "visits",
          withLegend: false,
        },
      },
    ],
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
  await page
    .getByRole("dialog", { name: "Delete dashboard?" })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: legacyTitle, exact: true }),
  ).toHaveCount(0);
  await openPageRow(page, `${legacyTitle} (copy)`);
  const legacyCanvas = page.locator("iframe").first().contentFrame();
  await expect(
    legacyCanvas.getByRole("img", { name: /North Clinic, donations: 7/i }),
  ).toBeVisible({ timeout: MEDIUM_WAIT });
  await expect(
    legacyCanvas.getByRole("img", { name: /South Clinic, visits: 11/i }),
  ).toBeVisible({ timeout: MEDIUM_WAIT });
});

test("the list changes the label while an open editor recovers a lost save reply", async ({
  page,
  e2eWorkerDb,
  listFixtures,
}) => {
  const title = "Clinic report in two tabs";
  const id = await seedIllustratedReport(listFixtures, title, true);
  await seedDraft(listFixtures, {
    title: "Another dashboard",
    type: "dashboard",
  });
  const before = await readDraft({ admin: listFixtures.admin, dataPageId: id });
  await signInToList(page, listFixtures, e2eWorkerDb.primaryUser);
  await changeType(page, title, "Article or blog post");
  expect(await readPageType(listFixtures, id)).toBe("article");
  await openPageRow(page, title);
  await expect(page.getByLabel("Page content")).toContainText(BODY);
  await expect(page.locator("[data-page-width]")).toHaveAttribute(
    "data-page-width",
    "narrow",
  );
  await expectPicture(page, LOGO_ALT);
  await expectPicture(page, PICTURE_ALT);
  expect(
    await readDraft({ admin: listFixtures.admin, dataPageId: id }),
  ).toEqual(before);

  await openEditorInNewTab(page, listFixtures, id, async (editor) => {
    const { lostSave, dropReply } = await _dropNextSaveReply(editor);
    const content = editor.getByLabel("Page content");
    const firstEdit = "The reply was lost.";
    const secondEdit = "Work continued.";
    const attachRecoveryTrace = await recordDraftRecovery(editor, secondEdit);
    await insertAtParagraphEnd(
      content.getByText(BODY, { exact: true }),
      ` ${firstEdit}`,
    );
    await expect(content).toContainText(firstEdit);
    expect(await lostSave).toBe(200);
    await expect(
      editor.getByRole("paragraph").filter({ hasText: /^Not saved yet$/ }),
    ).toBeVisible();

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
      await expect(
        editor.getByText(/changed in another tab or on another device/),
      ).toHaveCount(0);
      expect(
        await editor.locator("html").getAttribute("data-list-test-conflict"),
      ).toBeNull();
    } catch (error) {
      await attachRecoveryTrace();
      throw error;
    }
    expect(await readPageType(listFixtures, id)).toBe("dashboard");
  });
});
