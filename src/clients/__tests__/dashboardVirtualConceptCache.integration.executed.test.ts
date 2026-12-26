import { describe, expect, it, vi } from "vitest";
import { MapSnapshotJson } from "@/clients/maps/MapSnapshot/MapSnapshotJson/MapSnapshotJson";
import * as conceptPlanner from "@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import {
  resolveMappingsMock,
  getVirtualDatasetsMock,
  getDatasetsMock,
  getColumnsMock,
  getConceptsMock,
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
  dashboard,
  settings,
  saveSettings,
  withWarmVirtual,
  publish,
} from "./dashboardVirtualConceptCacheTestHelpers";
import { createMapPublicationFixture } from "./mapPublication.fixtures";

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
                  kind: "derived_dataset_needs_choice",
                  datasetId: virtual.dataset.id,
                  datasetName: "Collection V",
                  limitedSources: [
                    {
                      datasetId: secondary.dataset.id,
                      datasetName: "Collection B",
                    },
                  ],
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

      it.each(["columns", "unknown"] as const)(
        "checks the live nested %s read before materializing cached rows",
        async (readKind) => {
          const allowedSql = `SELECT lat, lon, 'Label' AS notes FROM "${secondary.dataset.id}"`;
          const liveSql =
            readKind === "columns"
              ? `SELECT lat, lon, notes FROM "${secondary.dataset.id}"`
              : `SELECT * FROM "${secondary.dataset.id}"`;
          getVirtualDatasetsMock.mockImplementation(
            async (filters?: { where?: { workspace_id?: unknown } }) => {
              return [
                {
                  datasetId: virtual.dataset.id,
                  rawSql: filters?.where?.workspace_id ? allowedSql : liveSql,
                },
              ];
            },
          );
          await withWarmVirtual({
            tier,
            run: async () => {
              await expect(publish()).rejects.toMatchObject({
                blockers: [
                  {
                    kind: "derived_dataset_needs_choice",
                    datasetId: virtual.dataset.id,
                    limitedSources: [{ datasetId: secondary.dataset.id }],
                  },
                ],
              });
            },
          });
          expect(runQueryMock).not.toHaveBeenCalled();
          expect(saveSettings).not.toHaveBeenCalled();
          expect(claimMock).not.toHaveBeenCalled();
          expect(uploadMock).not.toHaveBeenCalled();
        },
      );

      it.each(["all_columns", "custom"] as const)(
        "publishes a derived %s choice independently of a limited source",
        async (mode) => {
          resolveMappingsMock.mockResolvedValue(mappingsToSecondary);
          await withWarmVirtual({
            tier,
            run: async () => {
              await publish({
                ...settings,
                slices: {
                  ...settings.slices,
                  [virtual.dataset.id]:
                    mode === "custom"
                      ? {
                          mode,
                          columns: ["lat", "lon", "notes"],
                          rowFilters: [],
                        }
                      : { mode },
                },
              });
            },
          });
          const snapshot = MapSnapshotJson.fromJson(
            await uploadMock.mock.calls[0]![1].text(),
          );
          expect(
            snapshot.layers[0]!.featureCollection.features[0]!.properties,
          ).toEqual({ notes: "B note" });
        },
      );

      it.each([
        `SELECT lat, lon, 'Label' AS notes FROM "${secondary.dataset.id}"`,
        `SELECT lat, lon, 'Label' AS notes, lat AS value FROM "${secondary.dataset.id}" WHERE value > 0`,
      ])("publishes compatible source reads for %s", async (sql) => {
        getVirtualDatasetsMock.mockResolvedValue([
          { datasetId: virtual.dataset.id, rawSql: sql },
        ]);
        await withWarmVirtual({
          tier,
          run: async () => {
            await publish();
          },
        });
        const snapshot = MapSnapshotJson.fromJson(
          await uploadMock.mock.calls[0]![1].text(),
        );
        expect(
          snapshot.layers[0]!.featureCollection.features[0]!.properties,
        ).toEqual({ notes: "Label" });
      });

      it.each([false, true])(
        "keeps the derived root choice through two recursive sources: %s",
        async (isChosen) => {
          const intermediate = createMapPublicationFixture({
            name: "Collection W",
          });
          const readDatasets = getDatasetsMock.getMockImplementation()!;
          const readColumns = getColumnsMock.getMockImplementation()!;
          getDatasetsMock.mockImplementation(
            async (filters?: {
              where?: {
                id?: { in?: string[] };
                dataset_id?: { in?: string[] };
              };
            }) => {
              return [
                ...(await readDatasets(filters)),
                ...(!filters?.where?.dataset_id?.in &&
                (!filters?.where?.id?.in ||
                  filters.where.id.in.includes(intermediate.dataset.id))
                  ? [{ ...intermediate.dataset, sourceType: "virtual" }]
                  : []),
              ];
            },
          );
          getColumnsMock.mockImplementation(async (filters) => {
            return [
              ...(await readColumns(filters)),
              ...intermediate.datasetColumns,
            ];
          });
          getVirtualDatasetsMock.mockImplementation(
            async (filters?: {
              where?: {
                workspace_id?: unknown;
                dataset_id?: { in?: string[] };
              };
            }) => {
              return [
                {
                  datasetId: virtual.dataset.id,
                  rawSql: filters?.where?.workspace_id
                    ? `SELECT lat, lon, 'Label' AS notes FROM "${secondary.dataset.id}"`
                    : `SELECT * FROM "${intermediate.dataset.id}"`,
                },
                {
                  datasetId: intermediate.dataset.id,
                  rawSql: `SELECT lat, lon, notes FROM "${secondary.dataset.id}"`,
                },
              ].filter((entry) => {
                return (
                  !filters?.where?.dataset_id?.in ||
                  filters.where.dataset_id.in.includes(entry.datasetId)
                );
              });
            },
          );
          await withWarmVirtual({
            tier,
            run: async () => {
              if (isChosen) {
                await publish({
                  ...settings,
                  slices: {
                    ...settings.slices,
                    [virtual.dataset.id]: { mode: "all_columns" },
                  },
                });
              } else {
                await expect(publish()).rejects.toMatchObject({
                  blockers: [
                    {
                      kind: "derived_dataset_needs_choice",
                      datasetId: virtual.dataset.id,
                      limitedSources: [{ datasetId: secondary.dataset.id }],
                    },
                  ],
                });
              }
            },
          });
          if (isChosen) {
            const snapshot = MapSnapshotJson.fromJson(
              await uploadMock.mock.calls[0]![1].text(),
            );
            expect(
              snapshot.layers[0]!.featureCollection.features[0]!.properties,
            ).toEqual({ notes: "B note" });
          } else {
            expect(saveSettings).not.toHaveBeenCalled();
            expect(uploadMock).not.toHaveBeenCalled();
          }
        },
      );

      it("keeps workspace map publication independent of derived source choices", async () => {
        resolveMappingsMock.mockResolvedValue(mappingsToSecondary);
        await withWarmVirtual({
          tier,
          run: async () => {
            await publish(settings, "workspace");
          },
        });
        expect(resolveMappingsMock).not.toHaveBeenCalled();
        expect(runQueryMock).not.toHaveBeenCalled();
        expect(uploadMock).not.toHaveBeenCalled();
        expect(saveSettings).toHaveBeenCalledOnce();
      });

      it("requires a derived choice for a source row filter", async () => {
        getVirtualDatasetsMock.mockResolvedValue([
          {
            datasetId: virtual.dataset.id,
            rawSql: `SELECT lat, lon, 'Label' AS notes FROM "${secondary.dataset.id}"`,
          },
        ]);
        await withWarmVirtual({
          tier,
          run: async () => {
            await expect(
              publish({
                version: 1,
                slices: {
                  [secondary.dataset.id]: {
                    mode: "custom",
                    columns: ["lat", "lon"],
                    rowFilters: [
                      { kind: "enum", columnName: "notes", values: ["Open"] },
                    ],
                  },
                },
              }),
            ).rejects.toMatchObject({
              blockers: [
                {
                  kind: "derived_dataset_needs_choice",
                  datasetId: virtual.dataset.id,
                  limitedSources: [{ datasetId: secondary.dataset.id }],
                },
              ],
            });
          },
        });
        expect(runQueryMock).not.toHaveBeenCalled();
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

      it("takes no concept lease for a guarded physical dataset query", async () => {
        await withWarmVirtual({
          tier,
          run: async () => {
            const result = await WorkspaceQuerySession.runQuery({
              rawSql: `SELECT notes FROM "${secondary.dataset.id}"`,
              workspaceId: dashboard.workspaceId,
              assertQueryRelations: () => {},
            });
            expect(result.data).toEqual([{ notes: "B note" }]);
          },
        });
        expect(getConceptsMock).not.toHaveBeenCalled();
        expect(resolveMappingsMock).not.toHaveBeenCalled();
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
