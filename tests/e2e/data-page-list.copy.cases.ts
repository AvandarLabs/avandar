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
import type { ListFixtures } from "./data-page-list.fixtures";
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

type ExpectRecoveredDraftOptions = {
  editor: Page;
  fixtures: ListFixtures;
  dataPageId: string;
  phrases: string[];
  attachRecoveryTrace: () => Promise<void>;
};

async function _expectRecoveredDraft({
  editor,
  fixtures,
  dataPageId,
  phrases,
  attachRecoveryTrace,
}: Readonly<ExpectRecoveredDraftOptions>): Promise<void> {
  try {
    await expectSaved(editor);
    await expectDraftContains({
      fixtures,
      dataPageId,
      phrases,
    });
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
}

/** Covers the page list through its menu, editor, URL and offline reads. */

test("a copy keeps the picture, dataset restriction and type", async ({
  page,
  e2eWorkerDb,
  listFixtures,
}) => {
  const title = "Clinic donor report";
  const original = await seedIllustratedReport({
    fixtures: listFixtures,
    title,
  });
  await seedDraft({
    fixtures: listFixtures,
    seed: {
      title: "Notes about the clinics",
      type: "article",
    },
  });
  const dataset = await seedCloudDataset({
    fixtures: listFixtures,
    name: "Clinic donations",
  });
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

  await signInToList({
    page,
    fixtures: listFixtures,
    user: e2eWorkerDb.primaryUser,
  });
  await filterToDonorReports(page);
  const filteredUrl = page.url();
  const copy = await copyFromList({ page, fixtures: listFixtures, title });
  const copyTitle = `${title} (copy)`;
  const titleField = page.getByLabel("Page title");
  await expect(titleField).toHaveValue(copyTitle, { timeout: MEDIUM_WAIT });
  await expect(titleField).toBeFocused();
  await page.keyboard.type(" revised");
  await expect(titleField).toHaveValue(`${copyTitle} revised`);
  await expectPicture({ page, alt: PICTURE_ALT });
  const { data: copied } = await listFixtures.admin
    .from("data_pages__publish_settings")
    .select("settings")
    .eq("data_page_id", copy)
    .single()
    .throwOnError();
  expect(copied.settings).toEqual(settings);
  await expectSavedDraftTitle({
    fixtures: listFixtures,
    dataPageId: copy,
    title: `${copyTitle} revised`,
  });

  await page.goBack();
  await expect(page).toHaveURL(filteredUrl);
  await expect(
    page.getByRole("combobox", { name: "Type", exact: true }),
  ).toHaveValue(/^Donor report \(/);
  await expect(
    pageRow({ page, title: `${copyTitle} revised` }).getByRole("cell", {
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
  const original = await seedIllustratedReport({
    fixtures: listFixtures,
    title,
  });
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

  await signInToList({
    page,
    fixtures: listFixtures,
    user: e2eWorkerDb.primaryUser,
  });
  const copy = await copyFromList({ page, fixtures: listFixtures, title });
  await expectPicture({ page, alt: PICTURE_ALT });
  await deletePages({ fixtures: listFixtures, ids: [original] });
  expect(
    await readListPageFacts({ fixtures: listFixtures, ids: [original] }),
  ).toEqual([]);
  await openEditorInNewTab({
    page,
    fixtures: listFixtures,
    id: copy,
    run: async (reopened) => {
      await expect(reopened.getByLabel("Page content")).toContainText(BODY);
      await expectPicture({ page: reopened, alt: PICTURE_ALT });
    },
  });

  await openDashboards(page);
  await copyFromList({ page, fixtures: listFixtures, title: legacyTitle });
  await openDashboards(page);
  await openPageRow({ page, title: legacyTitle });
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Delete dashboard?" })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: legacyTitle, exact: true }),
  ).toHaveCount(0);
  await openPageRow({ page, title: `${legacyTitle} (copy)` });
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
  const id = await seedIllustratedReport({
    fixtures: listFixtures,
    title,
    withLogo: true,
  });
  await seedDraft({
    fixtures: listFixtures,
    seed: {
      title: "Another dashboard",
      type: "dashboard",
    },
  });
  const before = await readDraft({ admin: listFixtures.admin, dataPageId: id });
  await signInToList({
    page,
    fixtures: listFixtures,
    user: e2eWorkerDb.primaryUser,
  });
  await changeType({ page, title, type: "Article or blog post" });
  expect(await readPageType({ fixtures: listFixtures, id })).toBe("article");
  await openPageRow({ page, title });
  await expect(page.getByLabel("Page content")).toContainText(BODY);
  await expect(page.locator("[data-page-width]")).toHaveAttribute(
    "data-page-width",
    "narrow",
  );
  await expectPicture({ page, alt: LOGO_ALT });
  await expectPicture({ page, alt: PICTURE_ALT });
  expect(
    await readDraft({ admin: listFixtures.admin, dataPageId: id }),
  ).toEqual(before);

  await openEditorInNewTab({
    page,
    fixtures: listFixtures,
    id,
    run: async (editor) => {
      const { lostSave, dropReply } = await _dropNextSaveReply(editor);
      const content = editor.getByLabel("Page content");
      const firstEdit = "The reply was lost.";
      const secondEdit = "Work continued.";
      const attachRecoveryTrace = await recordDraftRecovery({
        editor,
        secondEdit,
      });
      await insertAtParagraphEnd({
        paragraph: content.getByText(BODY, { exact: true }),
        text: ` ${firstEdit}`,
      });
      await expect(content).toContainText(firstEdit);
      expect(await lostSave).toBe(200);
      await expect(
        editor.getByRole("paragraph").filter({ hasText: /^Not saved yet$/ }),
      ).toBeVisible();

      await page.bringToFront();
      await openDashboards(page);
      await changeType({ page, title, type: "Dashboard" });
      await editor.bringToFront();
      await editor.unroute("**/*", dropReply);
      await insertAtParagraphEnd({
        paragraph: content.getByText(firstEdit),
        text: ` ${secondEdit}`,
      });
      await expect(content).toContainText(firstEdit);
      await expect(content).toContainText(secondEdit);
      await _expectRecoveredDraft({
        editor,
        fixtures: listFixtures,
        dataPageId: id,
        phrases: [firstEdit, secondEdit],
        attachRecoveryTrace,
      });
      expect(await readPageType({ fixtures: listFixtures, id })).toBe(
        "dashboard",
      );
    },
  });
});
