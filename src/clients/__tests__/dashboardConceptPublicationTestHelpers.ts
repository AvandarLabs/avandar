import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createWebLogger } from "@avandar/logger";
import { afterEach, beforeEach, vi } from "vitest";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { uuid } from "$/lib/uuid";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers";
import { publishDashboard } from "@/clients/dashboards/DashboardClient/publishDashboard";
import { createQueryResult } from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { NO_LOADED_QUERY_RELATIONS } from "@/clients/qetl/QueryMediator/__tests__/loadedQueryRelations.fixtures";
import { withDuckDb } from "../../../tests/integration/queries/executedDuckDb";
import {
  getMapMock,
  getSaltMock,
  getDatasetsMock,
  getColumnsMock,
  getAttributesMock,
  getMappingsMock,
  getVirtualDatasetsMock,
  resolveMappingsMock,
  runQueryMock,
  uploadMock,
  claimMock,
  commitMock,
  loadCsvMock,
  loadQueryRelationsMock,
  getConceptsMock,
  getSessionMock,
  getWorkspacesMock,
  getIndividualsMock,
  getStatusesMock,
  operations,
} from "./dashboardConceptPublicationMocks";
import {
  createConceptPublicationFixture,
  createMapPublicationFixture,
} from "./mapPublication.fixtures";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { DashboardMutationContext } from "@/clients/dashboards/DashboardClient/DashboardClient.types";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";

/** Fixture value for primary. */
export const primary = createMapPublicationFixture({ name: "Collection A" });
/** Fixture value for secondary. */
export const secondary = createMapPublicationFixture({ name: "Collection B" });
/** Fixture value for concept. */
export const concept = createConceptPublicationFixture(primary);
/** Fixture value for concept id. */
export const conceptId = concept.conceptAttributes[0]!.conceptId;
const attributes = concept.conceptAttributes.map((attribute) => {
  return { ...attribute, isIdentifier: attribute.name === "lat" };
});
/** Fixture value for mappings to secondary. */
export const mappingsToSecondary = concept.datasetColumnMappings.map(
  (mapping, index) => {
    return {
      ...mapping,
      datasetId: secondary.dataset.id,
      datasetColumnId: secondary.datasetColumns[index]!.id,
    };
  },
);
/** Fixture value for saved map. */
export const savedMap = {
  ...primary.map,
  /** Map display name. */
  name: "Collection map",
  /** Map layer configuration. */
  config: {
    ...primary.map.config,
    layers: [
      {
        ...concept.layer,
        name: "Collection locations",
        source: {
          ...concept.layer.source,
          dataSource: {
            ...concept.layer.source.dataSource!,
            name: "Collection items",
          },
        },
      },
    ],
  },
};
/** Destructured test fixtures (dashboard). */
export const { dashboard } = primary;
/** Fixture value for settings. */
export const settings: PublishSettings.T = {
  version: 1,
  slices: {
    [secondary.dataset.id]: {
      mode: "custom",
      columns: ["lat", "lon"],
      rowFilters: [],
    },
  },
};
/** Fixture value for save settings. */
export const saveSettings =
  vi.fn<DashboardMutationContext["savePublishSettings"]>();
const context: DashboardMutationContext = {
  clientLogger: createWebLogger({ enabled: false }),
  dbClient: AvaSupabase.db(),
  parsers: DashboardParsers,
  getDashboardById: async () => {
    return dashboard;
  },
  getPublishSettings: async () => {
    return { settings, updatedAt: undefined };
  },
  savePublishSettings: saveSettings,
  validateDashboardSlug: async () => {
    return { isValid: true };
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  operations.length = 0;
  getMapMock.mockResolvedValue(savedMap);
  getSaltMock.mockResolvedValue("collection-map-salt");
  getDatasetsMock.mockResolvedValue([primary.dataset, secondary.dataset]);
  getColumnsMock.mockResolvedValue([
    ...primary.datasetColumns,
    ...secondary.datasetColumns,
  ]);
  getAttributesMock.mockResolvedValue(attributes);
  getMappingsMock.mockResolvedValue(concept.datasetColumnMappings);
  resolveMappingsMock.mockResolvedValue(concept.datasetColumnMappings);
  getVirtualDatasetsMock.mockResolvedValue([]);
  getConceptsMock.mockResolvedValue([{ id: conceptId }]);
  getSessionMock.mockResolvedValue({ user: { id: primary.dataset.ownerId } });
  getWorkspacesMock.mockResolvedValue([{ id: dashboard.workspaceId }]);
  getIndividualsMock.mockResolvedValue([
    { id: uuid(), externalId: "40.0", statusId: "active" },
  ]);
  getStatusesMock.mockResolvedValue([{ id: "active", name: "Active" }]);
  loadQueryRelationsMock.mockImplementation(async () => {
    operations.push("loadDatasets");
    return NO_LOADED_QUERY_RELATIONS;
  });
  claimMock.mockImplementation(
    async ({ dashboard: current }: { dashboard: Dashboard.T }) => {
      operations.push("claim");
      return {
        ...current,
        snapshotTransitionKind: "publish",
        snapshotTransitionRevision: "88888888-8888-4888-8888-888888888888",
      };
    },
  );
  commitMock.mockImplementation(
    async ({
      dashboard: current,
      updateModel,
    }: {
      dashboard: Dashboard.T;
      updateModel: Partial<Dashboard.T>;
    }) => {
      operations.push("commit");
      return { ...current, ...updateModel };
    },
  );
  saveSettings.mockImplementation(async (options) => {
    operations.push("save");
    return { settings: options.settings, updatedAt: "2026-12-26T00:00:00Z" };
  });
  uploadMock.mockImplementation(async () => {
    operations.push("upload");
    return { error: null };
  });
});
afterEach(() => {
  vi.restoreAllMocks();
});

function _configureConceptCsv({
  connection,
  directory,
}: Readonly<{
  connection: Parameters<Parameters<typeof withDuckDb>[0]>[0];
  directory: string;
}>): void {
  loadCsvMock.mockImplementation(
    async ({
      tableName,
      fileText,
      columns,
    }: {
      tableName: string;
      fileText: string;
      columns: Array<[string, string]>;
    }) => {
      operations.push("loadSpine");
      const path = join(directory, "spine.csv");
      await writeFile(path, fileText);
      const columnTypes = columns
        .map(([name, type]) => {
          return `'${name}': '${type}'`;
        })
        .join(", ");
      await connection.run(`CREATE OR REPLACE TABLE "${tableName}" AS
    SELECT * FROM read_csv('${path}', header=true, columns={${columnTypes}})`);
    },
  );
}

/** Helper to with sources in tests. */
export async function withSources(run: () => Promise<void>): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "concept-publication-"));
  try {
    await withDuckDb(async (connection) => {
      await connection.run(`CREATE TABLE "ava_rows_${primary.dataset.id}" AS
        SELECT 0 AS file_row_number, 40::DOUBLE AS lat, -73::DOUBLE AS lon, 'A note' AS notes`);
      await connection.run(`CREATE TABLE "ava_rows_${secondary.dataset.id}" AS
        SELECT 0 AS file_row_number, 40::DOUBLE AS lat, -73::DOUBLE AS lon, 'B note' AS notes`);
      _configureConceptCsv({ connection, directory });
      runQueryMock.mockImplementation(async (rawSql: string) => {
        operations.push(rawSql.startsWith("CREATE") ? "createView" : "query");
        const rows = (await connection.runAndReadAll(rawSql)).getRowObjects();
        return createQueryResult(
          rows.map((row): UnknownRow => {
            return Object.fromEntries(
              Object.entries(row).map(([name, value]) => {
                return [
                  name,
                  typeof value === "bigint" ? Number(value) : value,
                ];
              }),
            );
          }),
        );
      });
      await run();
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

/** Helper to publish in tests. */
export async function publish(
  selectedSettings: PublishSettings.T = settings,
): Promise<Dashboard.T> {
  return publishDashboard({
    context,
    params: {
      dashboardId: dashboard.id,
      visibility: "public",
      publishSettings: {
        settings: selectedSettings,
        expectedUpdatedAt: "2026-12-25T00:00:00Z",
      },
    },
  });
}

await vi.hoisted(async () => {
  await import("./dashboardConceptPublicationMocks");
});
