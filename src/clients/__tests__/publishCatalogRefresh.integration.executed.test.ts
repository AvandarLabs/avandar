/** Published virtual snapshots read the current workspace catalog. */
import "fake-indexeddb/auto";
import { createWebLogger } from "@avandar/logger";
import { where } from "@avandar/utils";
import { i18n } from "@lingui/core";
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers";
import { publishDashboard } from "@/clients/dashboards/DashboardClient/publishDashboard";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { ConceptClient } from "@/clients/ontology/ConceptClient";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { readUploadedNotes } from "./dashboardVirtualChartCache.helpers";
import { virtualChartCacheMocks as mocks } from "./dashboardVirtualChartCache.mocks";
import {
  allColumns,
  allDatasets,
  conceptId,
  intermediate,
  primary,
  resetCurrentSqlFixture,
  root,
  sqlById,
  withWarmNative,
} from "./derivedDatasetCurrentSql.fixtures";
import {
  createConceptPublicationFixture,
  createMapPublicationFixture,
} from "./mapPublication.fixtures";

beforeEach(async () => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  await resetCurrentSqlFixture();
});
afterEach(() => {
  vi.restoreAllMocks();
});
afterAll(async () => {
  AvaQueryClient.clear();
  await AvaDexie.DB.delete();
});

async function _publish(): Promise<void> {
  const dashboard = {
    ...root.dashboard,
    config: {
      content: [
        {
          type: "DataViz",
          props: {
            id: "notes",
            nlQuery: { rawSql: `SELECT notes FROM "${root.dataset.id}"` },
          },
        },
      ],
    },
  };
  const settings = { version: 1 as const, slices: {} };
  await publishDashboard({
    context: {
      clientLogger: createWebLogger({ enabled: false }),
      dbClient: AvaSupabase.db(),
      parsers: DashboardParsers,
      getDashboardById: async () => {
        return dashboard;
      },
      getPublishSettings: async () => {
        return { settings, updatedAt: undefined };
      },
      savePublishSettings: mocks.save,
      validateDashboardSlug: async () => {
        return { isValid: true };
      },
    },
    params: {
      dashboardId: dashboard.id,
      visibility: "public",
      publishSettings: { settings, expectedUpdatedAt: undefined },
    },
  });
}

it("publishes rows from a dataset added to a cached workspace catalog", async () => {
  await DatasetClient.withCache(AvaQueryClient)
    .withFetchQuery()
    .getAll(where("workspace_id", "eq", root.dataset.workspaceId));
  const added = createMapPublicationFixture({ name: "Added dataset" });
  allDatasets.push(added.dataset);
  allColumns.push(...added.datasetColumns);
  sqlById.set(
    intermediate.dataset.id,
    `SELECT lat, lon, notes FROM "${added.dataset.id}"`,
  );
  await withWarmNative({
    tier: "queryable",
    run: async (native) => {
      await native.connection.run(
        `CREATE TABLE "${added.dataset.id}" AS SELECT 40::DOUBLE AS lat, -73::DOUBLE AS lon, 'Added note' AS notes`,
      );
      QueryableRelationColumns.remember({
        datasetId: added.dataset.id,
        columns: "all",
        staleAt: undefined,
      });
      await _publish();
      expect(
        await readUploadedNotes({
          ...native,
          datasetId: root.dataset.id,
          uploadDataset: mocks.uploadDataset,
        }),
      ).toEqual(["Added note"]);
    },
  });
});

it("publishes rows from a case type added to a cached workspace catalog", async () => {
  await ConceptClient.withCache(AvaQueryClient)
    .withFetchQuery()
    .getAll(where("workspace_id", "eq", root.dataset.workspaceId));
  const added = createConceptPublicationFixture(primary);
  const addedId = added.conceptAttributes[0]!.conceptId;
  mocks.concepts.mockResolvedValue([{ id: conceptId }, { id: addedId }]);
  mocks.attributes.mockResolvedValue(
    added.conceptAttributes.map((attribute) => {
      return {
        ...attribute,
        isIdentifier: attribute.name === "lat",
      };
    }),
  );
  mocks.mappings.mockResolvedValue(added.datasetColumnMappings);
  mocks.resolvedMappings.mockResolvedValue(added.datasetColumnMappings);
  sqlById.set(
    intermediate.dataset.id,
    `SELECT lat, lon, notes FROM "concept_${addedId}"`,
  );
  await withWarmNative({
    tier: "queryable",
    run: async (native) => {
      await _publish();
      expect(
        await readUploadedNotes({
          ...native,
          datasetId: root.dataset.id,
          uploadDataset: mocks.uploadDataset,
        }),
      ).toEqual(["A note"]);
    },
  });
});

await vi.hoisted(async () => {
  await import("./dashboardVirtualChartCache.mocks");
});
