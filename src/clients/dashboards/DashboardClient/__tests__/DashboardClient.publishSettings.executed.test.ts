/** Stored settings determine the bytes uploaded on each publication. */
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { WorkspaceQuerySession } =
  await import("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession");
import { withDuckDb } from "../../../../../tests/integration/queries/executedDuckDb";
import {
  DashboardClient,
  getDatasetsMock,
  persistedSettingsState,
  persistedVisibilityState,
  uploadDatasetMock,
  uuidMock,
} from "./DashboardClient.transitions.fixtures";
import {
  DASHBOARD_ID,
  DATASET_IDS,
  WINNING_REVISION,
} from "./dashboardTransitionConstants";
import {
  makeCsvDataset,
  makePublishSettings,
  setUpDashboardTransitionMocks,
} from "./dashboardTransitionScenarios";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

const DATASET_ID = DATASET_IDS[1];

// This runner executes SQL without the app's translation macro transform.
vi.mock("@lingui/core/macro", () => {
  return {
    msg: (parts: TemplateStringsArray) => {
      return { id: parts.join("") };
    },
  };
});

function _captureDatasetUploads({
  connection,
  uploadedFile,
  files,
}: Readonly<{
  connection: Parameters<Parameters<typeof withDuckDb>[0]>[0];
  uploadedFile: string;
  files: Array<{ columns: string[]; rows: unknown[][] }>;
}>): void {
  uploadDatasetMock.mockImplementation(
    async ({
      datasetId,
      parquetBlob,
    }: {
      datasetId: Dataset.Id;
      parquetBlob: Blob;
    }) => {
      if (datasetId === DATASET_ID) {
        await writeFile(
          uploadedFile,
          new Uint8Array(await parquetBlob.arrayBuffer()),
        );
        const reader = await connection.runAndReadAll(
          `SELECT * FROM read_parquet('${uploadedFile}')`,
        );
        files.push({
          columns: reader.columnNames(),
          rows: reader.getRowsJson(),
        });
      }
    },
  );
}

beforeEach(() => {
  setUpDashboardTransitionMocks();
});

describe("stored publication limits", () => {
  it("uploads precisely the selected columns and rows on the first and following publish", async () => {
    const directory = await mkdtemp(join(tmpdir(), "dashboard-publish-"));
    const queryFile = join(directory, "query.parquet");
    const uploadedFile = join(directory, "uploaded.parquet");
    const files: Array<{ columns: string[]; rows: unknown[][] }> = [];
    const setCustomPublishSettings = (): void => {
      persistedSettingsState.current = {
        settings: {
          version: 1,
          slices: {
            ...makePublishSettings().slices,
            [DATASET_ID]: {
              mode: "custom",
              columns: ["county", "cases"],
              rowFilters: [
                { kind: "enum", columnName: "county", values: ["Alpine"] },
                {
                  kind: "range_date",
                  columnName: "onset",
                  start: "2026-01-01",
                  end: "2026-01-31",
                },
              ],
            },
          },
        },
        updatedAt: "2026-01-01T00:00:00Z",
      };
    };
    try {
      await withDuckDb(async (connection) => {
        await connection.run(`CREATE TABLE "${DATASET_ID}" AS SELECT * FROM (VALUES
          ('Alpine', 5, DATE '2026-01-10'), ('Kern', 9, DATE '2026-01-11'),
          ('Alpine', 40, DATE '2026-03-12'), (NULL, 7, NULL)
        ) AS t(county, cases, onset)`);
        vi.mocked(WorkspaceQuerySession.runQuery).mockImplementation(
          async ({ rawSql }) => {
            await connection.run(
              `COPY (${rawSql}) TO '${queryFile}' (FORMAT PARQUET)`,
            );
            return new Blob([new Uint8Array(await readFile(queryFile))]);
          },
        );
        getDatasetsMock.mockResolvedValue(DATASET_IDS.map(makeCsvDataset));
        _captureDatasetUploads({ connection, uploadedFile, files });
        setCustomPublishSettings();
        await DashboardClient.publishDashboard({
          dashboardId: DASHBOARD_ID,
          visibility: "public",
        });
        expect(persistedVisibilityState.current).toBe("public");
        uuidMock.mockReturnValueOnce(WINNING_REVISION);
        await connection.run(
          `INSERT INTO "${DATASET_ID}" VALUES ('Alpine', 6, DATE '2026-01-20'), ('Kern', 11, DATE '2026-01-20')`,
        );
        await DashboardClient.publishDashboard({
          dashboardId: DASHBOARD_ID,
          visibility: "public",
        });
      });

      expect(files).toEqual([
        { columns: ["county", "cases"], rows: [["Alpine", 5]] },
        {
          columns: ["county", "cases"],
          rows: [
            ["Alpine", 5],
            ["Alpine", 6],
          ],
        },
      ]);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
