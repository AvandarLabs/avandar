/** Derived dataset blockers and upload errors across chart snapshots. */
import "fake-indexeddb/auto";
import { createWebLogger } from "@avandar/logger";
import { i18n } from "@lingui/core";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers/DashboardParsers";
import { PublishBlockedError } from "@/clients/dashboards/DashboardClient/PublishBlockedError";
import { publishDashboard } from "@/clients/dashboards/DashboardClient/publishDashboard";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { withWarmNative } from "./dashboardVirtualChartCache.helpers";
import {
  resetVirtualChartCacheMocks,
  virtualChartCacheMocks as mocks,
} from "./dashboardVirtualChartCache.mocks";
import {
  createConceptPublicationFixture,
  createMapPublicationFixture,
} from "./mapPublication.fixtures";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

const primary = createMapPublicationFixture({ name: "Collection A" });
const secondary = createMapPublicationFixture({ name: "Collection B" });
const intermediate = createMapPublicationFixture({ name: "Collection V1" });
const root = createMapPublicationFixture({ name: "Collection V2" });
const other = createMapPublicationFixture({ name: "Collection V3" });
const rootDataset = { ...root.dataset, sourceType: "virtual" as const };
const otherDataset = { ...other.dataset, sourceType: "virtual" as const };
const intermediateDataset = {
  ...intermediate.dataset,
  sourceType: "virtual" as const,
};
const concept = createConceptPublicationFixture(primary);
const conceptId = concept.conceptAttributes[0]!.conceptId;
const conceptSql = `SELECT lat, lon, notes FROM "concept_${conceptId}"`;
const rootSql = `SELECT lat, lon, notes FROM "${intermediate.dataset.id}"`;
const principal = `w:${root.dataset.workspaceId}:${root.dataset.ownerId}`;
const allColumns = [primary, secondary, intermediate, root, other].flatMap(
  (fixture) => {
    return fixture.datasetColumns;
  },
);
const sqlById = new Map<Dataset.Id, string>();
let dashboard: Dashboard.T;
let settings: PublishSettings.T;

function _claim(current: Dashboard.T): Dashboard.T {
  return {
    ...current,
    snapshotTransitionKind: "publish",
    snapshotTransitionRevision: "88888888-8888-4888-8888-888888888888",
    snapshotTransitionPriorVisibility: "draft",
  };
}

function _resetMocks(
  order: "blockedFirst" | "uploadErrorFirst" = "blockedFirst",
): void {
  const chartDatasets =
    order === "blockedFirst"
      ? [rootDataset, otherDataset]
      : [otherDataset, rootDataset];
  dashboard = {
    ...root.dashboard,
    config: {
      content: chartDatasets.map((dataset) => {
        return {
          type: "DataViz",
          props: {
            id: dataset.id,
            nlQuery: { rawSql: `SELECT notes FROM "${dataset.id}"` },
          },
        };
      }),
    },
  };
  resetVirtualChartCacheMocks({
    allDatasets: [
      primary.dataset,
      secondary.dataset,
      intermediateDataset,
      ...chartDatasets,
    ],
    allColumns,
    sqlById,
    concept,
    conceptId,
    root,
    rootDataset,
    claim: _claim,
  });
}

function _restrictConceptDuringClaim(): void {
  mocks.claim.mockImplementationOnce(
    async ({ dashboard: current }: { dashboard: Dashboard.T }) => {
      mocks.resolvedMappings.mockResolvedValue(
        concept.datasetColumnMappings.map((mapping, index) => {
          return {
            ...mapping,
            datasetId: secondary.dataset.id,
            datasetColumnId: secondary.datasetColumns[index]!.id,
          };
        }),
      );
      return _claim(current);
    },
  );
}

async function _publish(): Promise<Dashboard.T> {
  return await publishDashboard({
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

async function _withWarmNative(tier: "queryable" | "storage"): Promise<void> {
  await withWarmNative({
    tier,
    primaryDatasetId: primary.dataset.id,
    secondaryDatasetId: secondary.dataset.id,
    intermediateDatasetId: intermediate.dataset.id,
    principal,
    sqlById,
    mocks,
    run: async () => {
      await _publish();
    },
  });
}

beforeEach(async () => {
  vi.clearAllMocks();
  i18n.loadAndActivate({ locale: "en", messages: {} });
  AvaQueryClient.clear();
  QueryableRelationColumns.clear();
  await AvaDexie.DB.RelationCacheEntry.clear();
  await AvaDexie.DB.RelationCachePayload.clear();
  sqlById.clear();
  sqlById.set(root.dataset.id, rootSql);
  sqlById.set(intermediate.dataset.id, conceptSql);
  sqlById.set(
    other.dataset.id,
    `SELECT lat, lon, notes FROM "${primary.dataset.id}"`,
  );
  settings = {
    version: 1,
    slices: {
      [secondary.dataset.id]: {
        mode: "custom",
        columns: ["lat", "lon"],
        rowFilters: [],
      },
      [root.dataset.id]: { mode: "queried" },
      [other.dataset.id]: { mode: "queried" },
    },
  };
  mocks.uploadDataset.mockResolvedValue(undefined);
  _resetMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  AvaQueryClient.clear();
  await AvaDexie.DB.delete();
});

describe.each(["queryable", "storage"] as const)(
  "chart snapshot failures with a warm %s tier",
  (tier) => {
    it.each(["blockedFirst", "uploadErrorFirst"] as const)(
      "reports the derived blocker without an upload notice in %s order",
      async (order) => {
        _resetMocks(order);
        _restrictConceptDuringClaim();
        mocks.uploadDataset.mockImplementation(async ({ datasetId }) => {
          if (datasetId === other.dataset.id) {
            throw new Error("storage unavailable");
          }
        });
        const publication = _withWarmNative(tier);
        await expect(publication).rejects.toBeInstanceOf(PublishBlockedError);
        await expect(publication).rejects.toMatchObject({
          blockers: [
            {
              kind: "derived_dataset_needs_choice",
              datasetId: root.dataset.id,
              limitedSources: [{ datasetId: secondary.dataset.id }],
            },
          ],
        });
        expect(mocks.uploadDataset).toHaveBeenCalledOnce();
        expect(mocks.uploadDataset).toHaveBeenCalledWith(
          expect.objectContaining({ datasetId: other.dataset.id }),
        );
        expect(mocks.abort).toHaveBeenCalledOnce();
        expect(mocks.commit).not.toHaveBeenCalled();
        expect(mocks.notify).not.toHaveBeenCalled();
      },
    );

    it("reports every derived dataset that becomes blocked during publication", async () => {
      sqlById.set(other.dataset.id, rootSql);
      _restrictConceptDuringClaim();
      const publication = _withWarmNative(tier);
      await expect(publication).rejects.toBeInstanceOf(PublishBlockedError);
      await expect(publication).rejects.toMatchObject({
        blockers: expect.arrayContaining([
          {
            kind: "derived_dataset_needs_choice",
            datasetId: root.dataset.id,
            datasetName: "Collection V2",
            limitedSources: [
              { datasetId: secondary.dataset.id, datasetName: "Collection B" },
            ],
          },
          {
            kind: "derived_dataset_needs_choice",
            datasetId: other.dataset.id,
            datasetName: "Collection V3",
            limitedSources: [
              { datasetId: secondary.dataset.id, datasetName: "Collection B" },
            ],
          },
        ]),
      });
      expect(mocks.abort).toHaveBeenCalledOnce();
      expect(mocks.commit).not.toHaveBeenCalled();
      expect(mocks.notify).not.toHaveBeenCalled();
    });

    it("reports an upload failure when every derived dataset is allowed", async () => {
      mocks.uploadDataset.mockImplementation(async ({ datasetId }) => {
        if (datasetId === other.dataset.id) {
          throw new Error("storage unavailable");
        }
      });
      await expect(_withWarmNative(tier)).rejects.toThrow(
        "storage unavailable",
      );
      expect(mocks.notify).toHaveBeenCalledExactlyOnceWith({
        title: "Unable to publish dashboard",
        message:
          "Some datasets are not synced online yet or failed to publish. storage unavailable",
      });
      expect(mocks.abort).toHaveBeenCalledOnce();
      expect(mocks.commit).not.toHaveBeenCalled();
    });
  },
);

describe("staged publication rollback", () => {
  it.each([
    "Staged snapshot cleanup failed.",
    "Dashboard snapshot transition changed.",
  ])("reports the dataset choice when rollback fails: %s", async (message) => {
    _restrictConceptDuringClaim();
    mocks.abort.mockRejectedValueOnce(new Error(message));
    const publication = _withWarmNative("queryable");
    await expect(publication).rejects.toBeInstanceOf(PublishBlockedError);
    await expect(publication).rejects.toMatchObject({
      blockers: [
        {
          kind: "derived_dataset_needs_choice",
          datasetId: root.dataset.id,
          limitedSources: [{ datasetId: secondary.dataset.id }],
        },
      ],
    });
    expect(mocks.abort).toHaveBeenCalledOnce();
    expect(mocks.commit).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it("reports rollback failure after an upload failure", async () => {
    mocks.uploadDataset.mockRejectedValue(new Error("storage unavailable"));
    mocks.abort.mockRejectedValueOnce(
      new Error("Staged snapshot cleanup failed."),
    );
    await expect(_withWarmNative("queryable")).rejects.toThrow(
      "Staged snapshot cleanup failed.",
    );
    expect(mocks.abort).toHaveBeenCalledOnce();
  });
});

await vi.hoisted(async () => {
  await import("./dashboardVirtualChartCache.mocks");
});
