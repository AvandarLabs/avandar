import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { expect, seedCloudDataset, seedDraft } from "./data-page-list.fixtures";
import { replayCapturedReads } from "./data-page-list.offlineReplay";
import { openPageRow, pageRow } from "./data-page-list.ui";
import { withDataPageContext } from "./dataPagePublicLinkTestHelpers";
import { openDashboards } from "./helpers/dataPagePictureEditorHelpers";
import { parseDatasetIdFromDataManagerUrl } from "./helpers/manualUploadCloudSyncFlow";
import { signInToDataPageWorkspace } from "./helpers/signInToDataPageWorkspace";
import { getSupabaseUrlFromEnv } from "./helpers/supabase";
import { MEDIUM_WAIT } from "./helpers/timeouts";
import type { ListFixtures } from "./data-page-list.fixtures";
import type { E2EWorkerDb } from "./fixtures/e2e.fixture";
import type { Browser, Page } from "@playwright/test";

type OfflineFixture = {
  page: Page;
  e2eWorkerDb: E2EWorkerDb;
  listFixtures: ListFixtures;
};

type SeededStatisticsPages = {
  readyTitle: string;
  partialTitle: string;
  unopenedTitle: string;
  ready: string;
  partial: string;
};

type StatisticsFixture = Readonly<OfflineFixture & { filePath: string }>;

async function _seedStatisticsPages(
  options: StatisticsFixture,
): Promise<SeededStatisticsPages> {
  const { page, e2eWorkerDb, listFixtures } = options;
  const readyTitle = "Local clinic statistics";
  const partialTitle = "Cloud clinic statistics";
  const unopenedTitle = "Unopened clinic report";
  const cloudDataset = await seedCloudDataset({
    fixtures: listFixtures,
    name: "Cloud clinic visits",
  });

  await signInToDataPageWorkspace({
    page,
    options: {
      ...e2eWorkerDb.primaryUser,
      workspaceSlug: listFixtures.workspaceSlug,
    },
  });
  const localDataset = await _importLocalDataset(options);
  // The dataset must exist before its IDs can be written to the pages.
  // No dashboard route has loaded yet.
  const ready = await seedDraft({
    fixtures: listFixtures,
    seed: {
      title: readyTitle,
      document: _makeStatisticsDocument({
        title: readyTitle,
        datasetId: localDataset,
      }),
    },
  });
  const partial = await seedDraft({
    fixtures: listFixtures,
    seed: {
      title: partialTitle,
      document: _makeStatisticsDocument({
        title: partialTitle,
        datasetId: cloudDataset,
      }),
    },
  });
  await seedDraft({ fixtures: listFixtures, seed: { title: unopenedTitle } });
  return { readyTitle, partialTitle, unopenedTitle, ready, partial };
}

async function _warmPageCopies({
  page,
  listFixtures,
  ready,
  partial,
  readyTitle,
  partialTitle,
}: Readonly<
  Omit<SeededStatisticsPages, "unopenedTitle"> & {
    page: Page;
    listFixtures: ListFixtures;
  }
>): Promise<void> {
  const capture = await _capturePageReads({ page, ids: [ready, partial] });
  await openDashboards(page);
  await openPageRow({ page, title: partialTitle });
  await expect(page.getByLabel("Page title")).toHaveValue(partialTitle);
  await openDashboards(page);
  await openPageRow({ page, title: readyTitle });
  await expect(page.getByLabel("Page title")).toHaveValue(readyTitle);
  await expect(
    page.getByRole("img", { name: /North Clinic, visits: 7/i }),
  ).toBeVisible({ timeout: MEDIUM_WAIT });
  await expect(
    page.getByLabel("Page content").getByText("18", { exact: true }),
  ).toBeVisible();
  const { data: workspace } = await listFixtures.admin
    .from("workspaces")
    .select("owner_id")
    .eq("id", listFixtures.workspaceId)
    .single()
    .throwOnError();
  await capture(workspace.owner_id);
}

async function _goOffline(page: Page): Promise<void> {
  const supabaseOrigin = new URL(getSupabaseUrlFromEnv()).origin;
  await page.route(
    (url) => {
      return (
        (url.origin === supabaseOrigin &&
          /^\/(rest|storage|functions)\/v1\//.test(url.pathname)) ||
        /\/rpc\/(?:util__auth_user_may_select_data_page|data_pages__auth_user_has_draft_grant)$/.test(
          url.pathname,
        )
      );
    },
    (route) => {
      return route.abort("failed");
    },
  );
  await page.evaluate(() => {
    Object.defineProperty(navigator, "onLine", {
      value: false,
      configurable: true,
    });
    window.dispatchEvent(new Event("offline"));
  });
}

async function _expectFilteredClinicResults(page: Page): Promise<void> {
  await page.getByRole("button", { name: /^Clinic/ }).click();
  await page.getByRole("option", { name: "South Clinic", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Clinic, South Clinic" }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Page content").getByText("11", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: /South Clinic, visits: 11/i }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: /North Clinic, visits: 7/i }),
  ).toHaveCount(0);
}

async function _expectOfflineGadgets(
  options: StatisticsFixture,
): Promise<void> {
  const { page, listFixtures } = options;
  const pages = await _seedStatisticsPages(options);
  const { readyTitle, partialTitle, unopenedTitle } = pages;
  await _warmPageCopies({ page, listFixtures, ...pages });
  await openDashboards(page);
  await expect(pageRow({ page, title: readyTitle })).toContainText(
    "Offline ready",
  );
  await expect(pageRow({ page, title: partialTitle })).toContainText(
    "Partially offline",
  );
  await expect(pageRow({ page, title: unopenedTitle })).not.toContainText(
    /Offline ready|Partially offline/,
  );
  await _goOffline(page);
  await openPageRow({ page, title: readyTitle });
  await expect(page.getByLabel("Page title")).toHaveValue(readyTitle, {
    timeout: MEDIUM_WAIT,
  });
  await expect(
    page.getByRole("img", { name: /North Clinic, visits: 7/i }),
  ).toBeVisible({ timeout: MEDIUM_WAIT });
  await expect(
    page.getByLabel("Page content").getByText("18", { exact: true }),
  ).toBeVisible();
  await _expectFilteredClinicResults(page);
}

async function _openDatasetPreview({
  page,
  filePath,
}: Readonly<{ page: Page; filePath: string }>): Promise<void> {
  const errors: string[] = [];
  const onPageError = (error: Error) => {
    errors.push(error.message);
  };
  page.on("pageerror", onPageError);
  try {
    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      page
        .getByRole("tabpanel", { name: "Upload" })
        .getByRole("button", { name: "Upload a file" })
        .click(),
    ]);
    await chooser.setFiles(filePath);
    await expect(
      page.getByRole("heading", { name: "Data preview" }),
    ).toBeVisible({ timeout: MEDIUM_WAIT });
  } catch (error) {
    if (errors.length > 0) {
      throw new Error(
        `The CSV preview did not open. Browser errors: ${errors.join(", ")}`,
        { cause: error },
      );
    }
    throw error;
  } finally {
    page.off("pageerror", onPageError);
  }
}

async function _importLocalDataset(
  options: StatisticsFixture,
): Promise<string> {
  const { page, listFixtures: fixtures, filePath } = options;
  await page.getByRole("link", { name: "Data Sources" }).click();
  await page.getByRole("button", { name: "Add new dataset" }).click();
  await _openDatasetPreview({ page, filePath });
  await page
    .getByRole("checkbox", { name: /This dataset can be stored in the cloud/i })
    .uncheck();
  await page.getByRole("button", { name: "Save Dataset" }).click();
  const getDatasetId = () => {
    return parseDatasetIdFromDataManagerUrl({
      url: page.url(),
      workspaceSlug: fixtures.workspaceSlug,
    });
  };
  await expect.poll(getDatasetId, { timeout: MEDIUM_WAIT }).toBeDefined();
  const datasetId = getDatasetId();
  if (datasetId === undefined) {
    throw new Error("No dataset ID after upload");
  }
  fixtures.datasetIds.add(datasetId);
  await expect(page.getByText("Offline-only", { exact: true })).toBeVisible({
    timeout: MEDIUM_WAIT,
  });
  return datasetId;
}

function _makeClinicFilter(datasetId: string): DataPageDocument.Filter {
  return {
    id: crypto.randomUUID(),
    label: "Clinic",
    mode: "select_single",
    targets: [{ datasetId, columnName: "clinic" }],
    options: [],
    defaults: [],
  };
}

function _makeStatisticsDocument({
  title,
  datasetId,
}: Readonly<{ title: string; datasetId: string }>): DataPageDocument.T {
  return {
    ...DataPageDocument.makeEmpty(),
    header: { title },
    filters: [_makeClinicFilter(datasetId)],
    blocks: [
      {
        type: "gadget",
        id: crypto.randomUUID(),
        kind: "chart",
        name: "Clinic visits",
        settings: {
          query: {
            sql: `SELECT clinic, SUM(visits) AS visits FROM "${datasetId}" GROUP BY clinic ORDER BY clinic`,
          },
          columns: {
            keyedBy: "columnName",
            vizConfig: {
              vizType: "bar",
              xAxisKey: "clinic",
              withLegend: false,
              series: [{ renderAs: "bar", key: "visits" }],
            },
          },
        },
      },
      {
        type: "gadget",
        id: crypto.randomUUID(),
        kind: "number",
        name: "Total clinic visits",
        settings: {
          query: { sql: `SELECT SUM(visits) AS visits FROM "${datasetId}"` },
        },
      },
    ],
  };
}

async function _capturePageReads({
  page,
  ids,
}: Readonly<{ page: Page; ids: string[] }>): Promise<
  (accountId: string) => Promise<void>
> {
  const supabaseOrigin = new URL(getSupabaseUrlFromEnv()).origin;
  const reads = new Map<string, string>();
  const filters = ids.map((id) => {
    return `eq.${id}`;
  });
  const matches = (url: URL) => {
    const filter =
      url.pathname === "/rest/v1/data_pages"
        ? url.searchParams.get("id")
        : url.pathname === "/rest/v1/data_pages__drafts"
          ? url.searchParams.get("data_page_id")
          : null;
    return (
      url.origin === supabaseOrigin &&
      filter !== null &&
      filters.includes(filter)
    );
  };
  await page.route(matches, async (route) => {
    if (route.request().method() !== "GET") {
      await route.fallback();
      return;
    }
    const response = await route.fetch();
    if (response.ok()) {
      reads.set(route.request().url(), await response.text());
    }
    await route.fulfill({ response });
  });

  // Vite does not register Workbox. Seed only the copies of the page and
  // draft reads that were actually opened. Dataset reads use the real cache.
  return async (accountId) => {
    await page.unroute(matches);
    await page.evaluate(replayCapturedReads, {
      account: accountId,
      entries: [...reads],
    });
  };
}

/**
 * Checks list badges and fresh offline results after changing a page filter.
 */
export async function expectOfflineGadgets(
  options: Readonly<
    OfflineFixture & {
      baseURL: string | undefined;
      browser: Browser;
    }
  >,
): Promise<void> {
  const { browser, baseURL } = options;
  const directory = await mkdtemp(join(tmpdir(), "e2e-clinic-visits-"));
  try {
    const filePath = join(directory, "clinic-visits.csv");
    await writeFile(
      filePath,
      "clinic,visits\nNorth Clinic,7\nSouth Clinic,11\n",
    );
    if (browser.browserType().name() === "webkit") {
      // WebKit needs a persistent profile to keep dataset blobs in IndexedDB.
      await withDataPageContext({
        browser,
        baseURL,
        run: async (context) => {
          const page = context.pages()[0] ?? (await context.newPage());
          await _expectOfflineGadgets({ ...options, page, filePath });
        },
      });
      return;
    }
    await _expectOfflineGadgets({ ...options, filePath });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
