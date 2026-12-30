import { expect } from "@playwright/test";
import { googleSheetsLiveConnectorE2e } from "../liveConnectors/googleSheetsLiveConnectorE2e";
import { postgresTableLiveConnectorE2e } from "../liveConnectors/postgresTableLiveConnectorE2e";
import { withLiveConnector } from "../liveConnectors/withLiveConnector";
import { linkedDatasetTypes } from "./linkedDatasetTypes";
import { manualDatasetTypes } from "./manualDatasetTypes";
import { openDataDatasetTypes } from "./openDataDatasetTypes";
import type { DatasetSource } from "$/models/datasets/DatasetSource/DatasetSource";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { E2EWorkerDb } from "../../fixtures/e2e.fixture";
import type { LiveConnectorE2e } from "../liveConnectors/LiveConnectorE2e.types";
import type { SavedDataset } from "../saveCloudOnlyDataset";
import type { Page } from "@playwright/test";

/** One source's UI path to a saved dataset, checked before fixture teardown. */
export type Adapter = (
  options: Readonly<{
    page: Page;
    e2eWorkerDb: E2EWorkerDb;
    check: (dataset: SavedDataset, admin: AvaSupabaseDBClient) => Promise<void>;
  }>,
) => Promise<void>;

function _liveAdapter(connector: LiveConnectorE2e): Adapter {
  return async ({ page, e2eWorkerDb, check }) => {
    await withLiveConnector({
      page,
      e2eWorkerDb,
      connector,
      body: async (context) => {
        const exportRequest =
          connector === googleSheetsLiveConnectorE2e
            ? page.waitForRequest((request) => {
                return (
                  request.url().includes("docs.google.com/spreadsheets/") &&
                  request.url().includes("/export?")
                );
              })
            : undefined;
        void exportRequest?.catch(() => {});
        const dataset = await context.session.importDataset(page);
        if (exportRequest) {
          expect(
            new URL((await exportRequest).url()).searchParams.get("gid"),
          ).toBe("0");
        }
        await check(dataset, context.supabaseAdminClient);
      },
    });
  };
}

/** Drives each source through its import UI and checks its saved types. */
const BY_SOURCE_TYPE: Record<DatasetSource.SourceType, Adapter> = {
  csv_file: manualDatasetTypes.csv,
  xlsx_file: manualDatasetTypes.xlsx,
  pdf_file: manualDatasetTypes.pdf,
  open_data: openDataDatasetTypes,
  virtual: linkedDatasetTypes,
  google_sheets: _liveAdapter(googleSheetsLiveConnectorE2e),
  postgres_table: _liveAdapter(postgresTableLiveConnectorE2e),
};

/** Exhaustive registry of E2E dataset-source type-preservation adapters. */
export const DatasetTypeRegistry = {
  /** Adapters keyed by `DatasetSource.SourceType`. */
  BY_SOURCE_TYPE,
};
