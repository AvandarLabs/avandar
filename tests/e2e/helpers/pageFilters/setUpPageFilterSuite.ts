/**
 * What every page filter spec starts from: three imported datasets and a saved
 * map, removed afterwards, and a page over them.
 */
import { withDataPageContext } from "../../dataPagePublicLinkTestHelpers";
import { expect, test } from "../../fixtures/e2e.fixture";
import { deleteDatasetFixture } from "../deleteDatasetFixture";
import { deleteMapsByIds } from "../deleteMapsByIds";
import { openDevDataPage } from "../openDevDataPage";
import { seedAvaMap } from "../seedAvaMap";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "../supabaseAdminClient";
import { MEDIUM_WAIT } from "../timeouts";
import { installDataHold } from "./dataHoldHelpers";
import { importCsvRows } from "./importCsvRows";
import {
  getPageFilterBlock,
  makePageFilterBlocks,
} from "./pageFilterBlocksHelpers";
import {
  BED_ROWS,
  BEDS_FILE,
  CASE_ROWS,
  CASES_FILE,
  CLINIC_ROWS,
  CLINICS_FILE,
} from "./pageFilterRowsHelpers";
import type { E2EWorkerDb } from "../../fixtures/e2e.fixture";
import type { DevDataPage } from "../openDevDataPage";
import type { SeededPageFilterData } from "./pageFilterBlocksHelpers";
import type { Browser, Page } from "@playwright/test";

type WithPageOptions = {
  browser: Browser;
  baseURL: string | undefined;
  e2eWorkerDb: E2EWorkerDb;
  language?: "ar";
  hasTouch?: boolean;
  deviceScaleFactor?: number;
  numberOnly?: boolean;
  run: (page: Page, devPage: DevDataPage) => Promise<void>;
};

/** Opens the page in a context that can keep the datasets' rows. */
async function _withPage(
  options: Readonly<
    WithPageOptions & { seeded: SeededPageFilterData; total: number }
  >,
): Promise<void> {
  const { browser, baseURL, e2eWorkerDb, language, run, seeded } = options;
  await withDataPageContext({
    browser,
    baseURL,
    hasTouch: options.hasTouch,
    deviceScaleFactor: options.deviceScaleFactor,
    run: async (context) => {
      const page = await context.newPage();
      await installDataHold(page);
      const blocks = makePageFilterBlocks(seeded);
      const devPage = await openDevDataPage(page, {
        e2eWorkerDb,
        blocks: options.numberOnly ? blocks.slice(0, 1) : blocks,
        language,
      });
      await expect(
        getPageFilterBlock({ page, name: "total" }).getByText(
          String(options.total),
        ),
      ).toBeVisible({
        timeout: MEDIUM_WAIT,
      });
      await run(page, devPage);
    },
  });
}

/** Saves a map and imports the datasets before the specs of a suite run. */
function _seedBeforeAll({
  seeded,
  caseRows,
}: Readonly<{
  seeded: SeededPageFilterData;
  caseRows: ReadonlyArray<Record<string, string | number>>;
}>): void {
  test.beforeAll(async ({ e2eWorkerDb }) => {
    const admin = createSupabaseAdminClient();
    seeded.workspaceId = await getWorkspaceIdBySlug({
      supabaseAdminClient: admin,
      slug: e2eWorkerDb.workspaceSlug,
    });
    seeded.mapId = await seedAvaMap({
      admin,
      workspaceId: seeded.workspaceId,
      ownerEmail: e2eWorkerDb.primaryUser.email,
      name: "Where cases are",
    });
  });

  // One hook for each import, so that each has a timeout of its own.
  [
    { fileName: CASES_FILE, rows: caseRows },
    { fileName: BEDS_FILE, rows: BED_ROWS },
    { fileName: CLINICS_FILE, rows: CLINIC_ROWS },
  ].forEach(({ fileName, rows }) => {
    test.beforeAll(async ({ browser, e2eWorkerDb }, testInfo) => {
      await importCsvRows({
        browser,
        baseURL: testInfo.project.use.baseURL,
        e2eWorkerDb,
        fileName,
        rows,
        onDatasetCreated: (datasetId) => {
          seeded.datasetIds[fileName] = datasetId;
        },
      });
    });
  });
}

/**
 * Runs a deletion until it succeeds. The local Supabase port can reset a new
 * connection before the request arrives, and a deletion is safe to repeat.
 */
async function _repeatUntilDeleted(
  deletion: () => Promise<void>,
): Promise<void> {
  await expect(deletion).toPass({ timeout: MEDIUM_WAIT });
}

/** Removes what was seeded, whichever of it was. */
function _removeAfterAll(seeded: SeededPageFilterData): void {
  test.afterAll(async () => {
    const admin = createSupabaseAdminClient();
    const { workspaceId, mapId, datasetIds } = seeded;
    const deletions = await Promise.allSettled([
      ...(mapId ? [deleteMapsByIds({ admin, mapIds: [mapId] })] : []),
      ...Object.values(datasetIds).map((datasetId) => {
        return _repeatUntilDeleted(async () => {
          await deleteDatasetFixture({
            admin,
            datasetId,
            workspaceId: workspaceId!,
          });
        });
      }),
    ]);
    const errors = deletions.flatMap((deletion) => {
      return deletion.status === "rejected" ? [deletion.reason] : [];
    });
    if (errors.length > 0) {
      throw new AggregateError(errors, "Page filter fixture cleanup failed");
    }
  });
}

/**
 * Registers the hooks that seed and remove a suite's data. Call it inside a
 * `test.describe`, and open the page with what it returns.
 */
export function setUpPageFilterSuite(
  options?: Readonly<{
    caseRows?: ReadonlyArray<Record<string, string | number>>;
  }>,
): {
  withPage: (options: Readonly<WithPageOptions>) => Promise<void>;
} {
  const seeded: SeededPageFilterData = { datasetIds: {} };
  const suiteRows = options?.caseRows ?? CASE_ROWS;
  _seedBeforeAll({ seeded, caseRows: suiteRows });
  _removeAfterAll(seeded);
  return {
    withPage: async (pageOptions) => {
      await _withPage({
        ...pageOptions,
        seeded,
        total: suiteRows.reduce((sum, row) => {
          return sum + Number(row.cases);
        }, 0),
      });
    },
  };
}
