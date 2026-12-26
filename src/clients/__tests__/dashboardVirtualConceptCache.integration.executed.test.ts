import { describe, expect, it, vi } from "vitest";
import { MapSnapshotJson } from "@/clients/maps/MapSnapshot/MapSnapshotJson/MapSnapshotJson";
import * as conceptPlanner from "@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import {
  resolveMappingsMock,
  runQueryMock,
  uploadMock,
  claimMock,
  loadParquetMock,
  operations,
} from "./dashboardVirtualConceptCacheMocks";
import {
  secondary,
  virtual,
  mappingsToSecondary,
  virtualSql,
  savedMap,
  dashboard,
  settings,
  saveSettings,
  withWarmVirtual,
  publish,
} from "./dashboardVirtualConceptCacheTestHelpers";

describe("public map queries through virtual concept caches", () => {
  describe.each(["queryable", "storage"] as const)(
    "with a warm %s tier",
    (tier) => {
      it("stops a public publish for the resolved restricted contributor before settings or snapshot writes", async () => {
        resolveMappingsMock.mockResolvedValue(mappingsToSecondary);
        await withWarmVirtual({
          tier: tier,
          run: async () => {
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
          },
        });
        expect(resolveMappingsMock).toHaveBeenCalledOnce();
        expect(runQueryMock).not.toHaveBeenCalled();
        expect(loadParquetMock).not.toHaveBeenCalled();
        expect(saveSettings).not.toHaveBeenCalled();
        expect(claimMock).not.toHaveBeenCalled();
        expect(uploadMock).not.toHaveBeenCalled();
      });

      it("publishes the allowed current concept rows through the real relation loader", async () => {
        const planned = vi.spyOn(
          conceptPlanner,
          "getConceptRelationPlansFromSql",
        );
        await withWarmVirtual({
          tier: tier,
          run: async () => {
            await publish();
          },
        });
        const snapshot = MapSnapshotJson.fromJson(
          await uploadMock.mock.calls[0]![1].text(),
        );
        expect(
          snapshot.layers[0]!.featureCollection.features.map((feature) => {
            return {
              geometry: feature.geometry,
              properties: feature.properties,
            };
          }),
        ).toEqual([
          {
            geometry: { type: "Point", coordinates: [-73, 40] },
            properties: { notes: "A note" },
          },
        ]);
        expect(
          planned.mock.calls.filter(([options]) => {
            return options.rawSql === virtualSql;
          }),
        ).toHaveLength(2);
        expect(resolveMappingsMock).toHaveBeenCalledTimes(2);
        expect(loadParquetMock).toHaveBeenCalledTimes(2);
        expect(saveSettings).toHaveBeenCalledExactlyOnceWith({
          dashboardId: dashboard.id,
          settings,
          expectedUpdatedAt: "2026-12-25T00:00:00Z",
        });
        expect(operations.slice(-5)).toEqual([
          "save",
          "claim",
          "upload",
          "reconcile",
          "commit",
        ]);
      });

      it("serves an ordinary workspace read from the virtual cache", async () => {
        resolveMappingsMock.mockResolvedValue(mappingsToSecondary);
        await withWarmVirtual({
          tier: tier,
          run: async () => {
            const result = await WorkspaceQuerySession.runQuery({
              rawSql: `SELECT notes FROM "${virtual.dataset.id}"`,
              workspaceId: dashboard.workspaceId,
            });
            expect(result.data).toEqual([{ notes: "B note" }]);
          },
        });
        expect(resolveMappingsMock).not.toHaveBeenCalled();
        expect(loadParquetMock).toHaveBeenCalledTimes(
          tier === "queryable" ? 0 : 1,
        );
        expect(saveSettings).not.toHaveBeenCalled();
        expect(uploadMock).not.toHaveBeenCalled();
      });
    },
  );
});

await vi.hoisted(async () => {
  await import("./dashboardVirtualConceptCacheMocks");
});
