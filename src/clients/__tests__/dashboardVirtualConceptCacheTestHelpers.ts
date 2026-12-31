import { createWebLogger } from "@avandar/logger";
import { afterEach, beforeEach, vi } from "vitest";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { uuid } from "$/lib/uuid";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers/DashboardParsers";
import { publishDashboard } from "@/clients/dashboards/DashboardClient/publishDashboard";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { DexieRelationCache } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache";
import {
  getMapMock,
  getSaltMock,
  getDatasetsMock,
  getColumnsMock,
  getAttributesMock,
  getMappingsMock,
  getVirtualDatasetsMock,
  resolveMappingsMock,
  uploadMock,
  claimMock,
  commitMock,
  getConceptsMock,
  getSessionMock,
  getWorkspacesMock,
  getIndividualsMock,
  getStatusesMock,
  operations,
} from "./dashboardVirtualConceptCacheMocks";
import {
  createConceptPublicationFixture,
  createMapPublicationFixture,
} from "./mapPublication.fixtures";
import { withWarmVirtualSources } from "./withWarmVirtualSources";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { DashboardMutationContext } from "@/clients/dashboards/DashboardClient/DashboardClient.types";

const primary = createMapPublicationFixture({ name: "Collection A" });
/** Fixture value for secondary. */
export const secondary = createMapPublicationFixture({ name: "Collection B" });
/** Fixture value for virtual. */
export const virtual = createMapPublicationFixture({ name: "Collection V" });
const virtualDataset = { ...virtual.dataset, sourceType: "virtual" as const };
const concept = createConceptPublicationFixture(primary);
const conceptId = concept.conceptAttributes[0]!.conceptId;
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
/** Fixture value for virtual sql. */
export const virtualSql = `SELECT lat, lon, notes FROM "concept_${conceptId}"`;
const principal = `w:${virtual.dataset.workspaceId}:${virtual.dataset.ownerId}`;
const allDatasets = [primary.dataset, secondary.dataset, virtualDataset];
const allColumns = [
  ...primary.datasetColumns,
  ...secondary.datasetColumns,
  ...virtual.datasetColumns,
];
/** Fixture value for saved map. */
export const savedMap = {
  ...virtual.map,
  /** Map display name. */
  name: "Collection map",
  /** Map layer configuration. */
  config: {
    ...virtual.map.config,
    layers: [
      {
        ...virtual.layer,
        name: "Collection locations",
        source: { ...virtual.layer.source, dataSource: virtualDataset },
      },
    ],
  },
};
/** Destructured test fixtures (dashboard). */
export const { dashboard } = virtual;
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

beforeEach(async () => {
  vi.clearAllMocks();
  operations.length = 0;
  QueryableRelationColumns.clear();
  await DexieRelationCache.evict(
    allDatasets.map(({ id }) => {
      return { kind: "dataset" as const, id };
    }),
    principal,
  );
  getMapMock.mockResolvedValue(savedMap);
  getSaltMock.mockResolvedValue("collection-map-salt");
  getDatasetsMock.mockImplementation(
    async (filters?: {
      where?: { id?: { in?: string[] }; dataset_id?: { in?: string[] } };
    }) => {
      const requested = filters?.where?.id?.in;
      const sourceIds = filters?.where?.dataset_id?.in;
      return sourceIds
        ? sourceIds.map((datasetId) => {
            return { datasetId };
          })
        : allDatasets.filter(({ id }) => {
            return !requested || requested.includes(id);
          });
    },
  );
  getColumnsMock.mockImplementation(
    async (filters?: {
      where?: { id?: { in?: string[] }; dataset_id?: { in?: string[] } };
    }) => {
      return allColumns.filter((column) => {
        return (
          (!filters?.where?.id?.in ||
            filters.where.id.in.includes(column.id)) &&
          (!filters?.where?.dataset_id?.in ||
            filters.where.dataset_id.in.includes(column.datasetId))
        );
      });
    },
  );
  getAttributesMock.mockResolvedValue(attributes);
  getMappingsMock.mockResolvedValue(concept.datasetColumnMappings);
  resolveMappingsMock.mockResolvedValue(concept.datasetColumnMappings);
  getVirtualDatasetsMock.mockImplementation(
    async (filters?: { where?: { dataset_id?: { in?: string[] } } }) => {
      const ids = filters?.where?.dataset_id?.in;
      return !ids || ids.includes(virtual.dataset.id)
        ? [{ datasetId: virtual.dataset.id, rawSql: virtualSql }]
        : [];
    },
  );
  getConceptsMock.mockResolvedValue([{ id: conceptId }]);
  getSessionMock.mockResolvedValue({ user: { id: virtual.dataset.ownerId } });
  getWorkspacesMock.mockResolvedValue([{ id: dashboard.workspaceId }]);
  getIndividualsMock.mockResolvedValue([
    { id: uuid(), externalId: "40.0", statusId: "active" },
  ]);
  getStatusesMock.mockResolvedValue([{ id: "active", name: "Active" }]);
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

/** Helper to with warm virtual in tests. */
export async function withWarmVirtual(
  options: Readonly<{
    tier: "queryable" | "storage";
    run: () => Promise<void>;
  }>,
): Promise<void> {
  await withWarmVirtualSources({
    ...options,
    sources: { primary, secondary, virtual, virtualSql, principal },
  });
}

/** Helper to publish in tests. */
export async function publish(
  selectedSettings: PublishSettings.T = settings,
  visibility: "public" | "workspace" = "public",
): Promise<Dashboard.T> {
  return await publishDashboard({
    context,
    params: {
      dashboardId: dashboard.id,
      visibility,
      publishSettings: {
        settings: selectedSettings,
        expectedUpdatedAt: "2026-12-25T00:00:00Z",
      },
    },
  });
}

await vi.hoisted(async () => {
  await import("./dashboardVirtualConceptCacheMocks");
});
