import { describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import * as publishPlanner from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { MapSnapshotJson } from "@/clients/maps/MapSnapshot/MapSnapshotJson/MapSnapshotJson";
import * as conceptPlanner from "@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql";
import * as conceptLoader from "@/clients/qetl/QueryMediator/conceptRelation/loadConceptRelations";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import {
  getMapMock,
  getDatasetsMock,
  resolveMappingsMock,
  runQueryMock,
  uploadMock,
  claimMock,
  loadCsvMock,
  loadQueryRelationsMock,
  getConceptsMock,
  getWorkspacesMock,
  operations,
} from "./dashboardConceptPublicationMocks";
import {
  primary,
  secondary,
  concept,
  conceptId,
  mappingsToSecondary,
  savedMap,
  dashboard,
  settings,
  saveSettings,
  withSources,
  publish,
} from "./dashboardConceptPublicationTestHelpers";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { QueryRelationCheck } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";

describe("concept publication execution plans", () => {
  it("writes the allowed concept relation built from resolved mappings", async () => {
    const resolved = vi.spyOn(conceptPlanner, "getConceptRelationPlansFromSql");
    const loaded = vi.spyOn(conceptLoader, "loadConceptRelations");
    await withSources(async () => {
      await publish();
    });
    const snapshot = MapSnapshotJson.fromJson(
      await uploadMock.mock.calls[0]![1].text(),
    );
    expect(
      snapshot.layers[0]!.featureCollection.features.map((feature) => {
        return { geometry: feature.geometry, properties: feature.properties };
      }),
    ).toEqual([
      {
        geometry: { type: "Point", coordinates: [-73, 40] },
        properties: { notes: "A note" },
      },
    ]);
    expect(loaded.mock.calls[0]![0].conceptRelations).toBe(
      await resolved.mock.results[0]!.value,
    );
    expect(resolveMappingsMock).toHaveBeenCalledTimes(2);
    expect(getMapMock).toHaveBeenCalledTimes(1);
    expect(saveSettings).toHaveBeenCalledExactlyOnceWith({
      dashboardId: dashboard.id,
      settings,
      expectedUpdatedAt: "2026-12-25T00:00:00Z",
    });
    expect(operations).toEqual([
      "loadDatasets",
      "loadSpine",
      "createView",
      "query",
      "loadDatasets",
      "loadSpine",
      "createView",
      "query",
      "save",
      "claim",
      "upload",
      "reconcile",
      "commit",
    ]);
  });

  it("stops before querying when execution resolves a limited same-workspace contributor", async () => {
    const plan = publishPlanner.planPublishDatasets;
    vi.spyOn(publishPlanner, "planPublishDatasets").mockImplementationOnce(
      (options) => {
        const result = plan(options);
        expect(result.blockers).toEqual([]);
        resolveMappingsMock.mockResolvedValue(mappingsToSecondary);
        return result;
      },
    );
    await withSources(async () => {
      await expect(publish()).rejects.toMatchObject({
        blockers: [
          {
            kind: "map_shows_held_back_data",
            mapName: savedMap.name,
            datasetId: secondary.dataset.id,
            datasetName: "Collection B",
            reason: "unknown",
          },
        ],
      });
    });
    expect(resolveMappingsMock).toHaveBeenCalledOnce();
    expect(getMapMock).toHaveBeenCalledOnce();
    expect(loadQueryRelationsMock).not.toHaveBeenCalled();
    expect(loadCsvMock).not.toHaveBeenCalled();
    expect(runQueryMock).not.toHaveBeenCalled();
    expect(saveSettings).not.toHaveBeenCalled();
    expect(claimMock).not.toHaveBeenCalled();
    expect(uploadMock).not.toHaveBeenCalled();
  });

  it("stops before querying when a resolved mapping column is unavailable", async () => {
    resolveMappingsMock.mockResolvedValue(
      concept.datasetColumnMappings.map((mapping) => {
        return { ...mapping, datasetColumnId: uuid<DatasetColumn.Id>() };
      }),
    );
    await expect(publish()).rejects.toThrow("does not exist");
    expect(resolveMappingsMock).toHaveBeenCalledOnce();
    expect(loadQueryRelationsMock).not.toHaveBeenCalled();
    expect(runQueryMock).not.toHaveBeenCalled();
    expect(saveSettings).not.toHaveBeenCalled();
    expect(claimMock).not.toHaveBeenCalled();
    expect(uploadMock).not.toHaveBeenCalled();
  });

  it("allows a mapping change to a whole dataset when another dataset is limited", async () => {
    const plan = publishPlanner.planPublishDatasets;
    vi.spyOn(publishPlanner, "planPublishDatasets").mockImplementationOnce(
      (options) => {
        const result = plan(options);
        resolveMappingsMock.mockResolvedValue(mappingsToSecondary);
        return result;
      },
    );
    const unrelatedId = uuid<Dataset.Id>();
    await withSources(async () => {
      await publish({
        version: 1,
        slices: {
          [secondary.dataset.id]: { mode: "all_columns" },
          [unrelatedId]: { mode: "custom", columns: ["label"], rowFilters: [] },
        },
      });
    });
    const snapshot = MapSnapshotJson.fromJson(
      await uploadMock.mock.calls[0]![1].text(),
    );
    expect(
      snapshot.layers[0]!.featureCollection.features[0]!.properties,
    ).toEqual({ notes: "B note" });
    expect(resolveMappingsMock).toHaveBeenCalledTimes(2);
    expect(getMapMock).toHaveBeenCalledOnce();
  });

  it("rejects with map_shows_held_back_data when concept mappings change after the point audit", async () => {
    resolveMappingsMock
      .mockResolvedValueOnce(concept.datasetColumnMappings)
      .mockResolvedValue(mappingsToSecondary);
    await withSources(async () => {
      await expect(publish()).rejects.toMatchObject({
        blockers: [
          {
            kind: "map_shows_held_back_data",
            mapName: savedMap.name,
            datasetId: secondary.dataset.id,
            datasetName: "Collection B",
            reason: "unknown",
          },
        ],
      });
    });
    expect(resolveMappingsMock).toHaveBeenCalledTimes(2);
    expect(loadQueryRelationsMock).toHaveBeenCalledOnce();
    expect(
      runQueryMock.mock.calls.filter(([rawSql]) => {
        return !rawSql.startsWith("CREATE");
      }),
    ).toHaveLength(1);
    expect(saveSettings).not.toHaveBeenCalled();
    expect(claimMock).not.toHaveBeenCalled();
    expect(uploadMock).not.toHaveBeenCalled();
  });

  it("keeps a publication assertion out of following workspace queries", async () => {
    resolveMappingsMock.mockResolvedValue(mappingsToSecondary);
    await withSources(async () => {
      await expect(publish()).rejects.toMatchObject({
        name: "PublishBlockedError",
      });
      expect(runQueryMock).not.toHaveBeenCalled();
      const result = await WorkspaceQuerySession.runQuery({
        rawSql: `SELECT notes FROM "concept_${conceptId}"`,
        workspaceId: dashboard.workspaceId,
      });
      expect(result.data).toEqual([{ notes: "B note" }]);
    });
    expect(saveSettings).not.toHaveBeenCalled();
    expect(uploadMock).not.toHaveBeenCalled();
  });

  it("executes the validated relation when mappings change after resolution", async () => {
    const loaded = vi.spyOn(conceptLoader, "loadConceptRelations");
    const assertQueryRelations = vi.fn(
      ({ conceptRelations: plans }: Readonly<QueryRelationCheck>) => {
        expect(plans[0]!.contributingDatasetIds).toEqual([primary.dataset.id]);
        resolveMappingsMock.mockResolvedValue(mappingsToSecondary);
      },
    );
    await withSources(async () => {
      const result = await WorkspaceQuerySession.runQuery({
        rawSql: `SELECT notes FROM "concept_${conceptId}"`,
        workspaceId: dashboard.workspaceId,
        assertQueryRelations,
      });
      expect(result.data).toEqual([{ notes: "A note" }]);
    });
    expect(assertQueryRelations).toHaveBeenCalledOnce();
    expect(resolveMappingsMock).toHaveBeenCalledOnce();
    expect(loaded.mock.calls[0]![0].conceptRelations).toBe(
      assertQueryRelations.mock.calls[0]![0].conceptRelations,
    );
  });

  it.each(["membership", "concept", "contributor"] as const)(
    "requires workspace authorization for the %s",
    async (scope) => {
      if (scope === "membership") {
        getWorkspacesMock.mockResolvedValue([]);
      } else if (scope === "concept") {
        getConceptsMock.mockResolvedValue([]);
      } else {
        getDatasetsMock.mockResolvedValue([primary.dataset]);
        resolveMappingsMock.mockResolvedValue(mappingsToSecondary);
      }
      await expect(publish()).rejects.toMatchObject({
        name:
          scope === "membership"
            ? "WorkspaceMembershipDeniedError"
            : "ConceptRelationDeniedError",
      });
      expect(loadQueryRelationsMock).not.toHaveBeenCalled();
      expect(runQueryMock).not.toHaveBeenCalled();
      expect(saveSettings).not.toHaveBeenCalled();
      expect(claimMock).not.toHaveBeenCalled();
      expect(uploadMock).not.toHaveBeenCalled();
    },
  );
});

await vi.hoisted(async () => {
  await import("./dashboardConceptPublicationMocks");
});
