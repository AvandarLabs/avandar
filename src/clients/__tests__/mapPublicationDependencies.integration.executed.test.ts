import { beforeEach, describe, expect, it, vi } from "vitest";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { createQueryResult } from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { getMapDatasetReads } from "@/clients/maps/MapSnapshot/getMapDatasetReads/getMapDatasetReads";
import { MapSourceHydration } from "@/views/GisApp/useGisApp/MapSourceHydration/MapSourceHydration";
import { withDuckDb } from "../../../tests/integration/queries/executedDuckDb";
import {
  createConceptPublicationFixture,
  createMapLayerWithContributor,
  createMapPublicationFixture,
} from "./mapPublication.fixtures";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { DatasetColumnMapping } from "$/models/ontology/AttributeMapping/DatasetColumnMapping/DatasetColumnMapping";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";

const { runQueryMock } = vi.hoisted(() => {
  return { runQueryMock: vi.fn() };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});

vi.mock(
  "@/clients/queries/runStructuredQueryWithMetadata/runStructuredQueryWithMetadata",
  () => {
    return { runStructuredQueryWithMetadata: vi.fn() };
  },
);

const { compileMapSnapshot } =
  await import("@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot");

describe("map publication dependencies with executed queries", () => {
  const primary = createMapPublicationFixture();
  const contributor = createMapPublicationFixture({
    name: "Eligibility",
    columnNames: ["flag", "group_id", "label"],
  });
  const datasets = [primary.dataset, contributor.dataset];
  const datasetColumns = [
    ...primary.datasetColumns,
    ...contributor.datasetColumns,
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  function getBlockers(
    options: Readonly<{
      config: AvaMapConfig.T;
      settings: PublishSettings.T;
      conceptAttributes?: readonly ConceptAttribute.T[];
      datasetColumnMappings?: readonly DatasetColumnMapping.T[];
    }>,
  ): ReturnType<typeof planPublishDatasets>["blockers"] {
    return planPublishDatasets({
      settings: options.settings,
      datasets: [],
      charts: [],
      pageFilterColumns: [],
      maps: [
        {
          mapId: primary.map.id,
          name: primary.map.name!,
          reads: getMapDatasetReads({
            config: options.config,
            conceptAttributes: options.conceptAttributes ?? [],
            datasetColumnMappings: options.datasetColumnMappings ?? [],
          }).map((read) => {
            return {
              ...read,
              datasetName: datasets.find((dataset) => {
                return dataset.id === read.datasetId;
              })!.name,
            };
          }),
        },
      ],
    }).blockers;
  }

  function toNumberRows(
    rows: ReadonlyArray<Record<string, unknown>>,
  ): UnknownRow[] {
    return rows.map((row): UnknownRow => {
      return Object.fromEntries(
        Object.entries(row).map(([name, value]) => {
          return [name, typeof value === "bigint" ? Number(value) : value];
        }),
      );
    });
  }

  async function executeSnapshot(
    options: Readonly<{
      config: AvaMapConfig.T;
      conceptTableName?: string;
      filterColumnName?: string;
    }>,
  ): Promise<Awaited<ReturnType<typeof compileMapSnapshot>>> {
    return withDuckDb(async (connection) => {
      await connection.run(`CREATE TABLE "${primary.dataset.id}" AS
        SELECT lat::DOUBLE AS lat, lon::DOUBLE AS lon,
          notes AS "${options.filterColumnName ?? "notes"}"
        FROM (VALUES (40, -73, 'Open'), (41, -74, 'Closed')) t(lat, lon, notes)`);
      await connection.run(`CREATE TABLE "${contributor.dataset.id}" AS
        SELECT 1::DOUBLE AS flag, 40::DOUBLE AS group_id, 'Eligible' AS label`);
      if (options.conceptTableName) {
        await connection.run(`CREATE VIEW "${options.conceptTableName}" AS
          SELECT flag, group_id, label FROM "${contributor.dataset.id}"`);
      }
      runQueryMock.mockImplementation(
        async ({ rawSql }: { rawSql: string }) => {
          const rows = (await connection.runAndReadAll(rawSql)).getRowObjects();
          return createQueryResult(toNumberRows(rows));
        },
      );
      return compileMapSnapshot({
        mapId: primary.map.id,
        mapName: primary.map.name!,
        mapConfig: options.config,
        queryContext: {
          workspaceId: primary.map.workspaceId,
          zoomBand: 0,
          simplificationReferenceLatitude: 0,
          datasets,
          datasetColumns,
          jitterSalt: "map-salt",
        },
        placesDatasetIds: new Set(),
      });
    });
  }

  describe.each(["dataset", "concept"] as const)(
    "%s contributor",
    (sourceKind) => {
      it.each(["join", "nested", "subqueryJoin"] as const)(
        "checks the relation controlling snapshot rows through a %s",
        async (kind) => {
          const concept = createConceptPublicationFixture(contributor);
          const conceptTableName =
            sourceKind === "concept"
              ? `concept_${concept.layer.source.dataSource!.id}`
              : undefined;
          const layer = createMapLayerWithContributor({
            layer: primary.layer,
            tableName: conceptTableName ?? contributor.dataset.id,
            kind,
          });
          const { config, issues } = MapSourceHydration.fromMetadata({
            config: { ...primary.map.config, layers: [layer] },
            datasetColumns,
            conceptAttributes: concept.conceptAttributes,
          });
          expect(issues).toEqual([]);
          const snapshot = await executeSnapshot({ config, conceptTableName });
          expect(
            snapshot.layers[0]!.featureCollection.features.map((feature) => {
              return feature.geometry;
            }),
          ).toEqual([{ type: "Point", coordinates: [-73, 40] }]);

          const readOptions = {
            config,
            conceptAttributes: concept.conceptAttributes,
            datasetColumnMappings: concept.datasetColumnMappings,
          };
          expect(
            getBlockers({
              ...readOptions,
              settings: {
                version: 1,
                slices: {
                  [contributor.dataset.id]: {
                    mode: "custom",
                    columns: ["flag"],
                    rowFilters: [],
                  },
                },
              },
            }),
          ).toContainEqual({
            kind: "map_shows_held_back_data",
            mapName: primary.map.name,
            datasetId: contributor.dataset.id,
            datasetName: "Eligibility",
            reason: "unknown",
          });
          expect(
            getBlockers({
              ...readOptions,
              settings: {
                version: 1,
                slices: { [contributor.dataset.id]: { mode: "all_columns" } },
              },
            }),
          ).toEqual([]);
        },
      );
    },
  );

  it("filters snapshot rows by a renamed nonprojected column and blocks publication when that column is held back", async () => {
    const columns = primary.datasetColumns.map(
      QueryColumn.makeFromDatasetColumn,
    );
    const layer = {
      ...primary.layer,
      popup: { columnIds: [], action: undefined },
      source: {
        ...primary.layer.source,
        sourceColumns: columns,
        filters: {
          type: "group" as const,
          combinator: "AND" as const,
          rules: [
            {
              type: "rule" as const,
              columnId: columns[2]!.id,
              operator: "=" as const,
              value: "Open",
            },
          ],
        },
      },
    };
    const { config, issues } = MapSourceHydration.fromMetadata({
      config: { ...primary.map.config, layers: [layer] },
      datasetColumns: datasetColumns.map((column) => {
        return column.id === columns[2]!.baseColumn.id
          ? { ...column, name: "availability" }
          : column;
      }),
      conceptAttributes: [],
    });
    expect(issues).toEqual([]);
    const snapshot = await executeSnapshot({
      config,
      filterColumnName: "availability",
    });
    expect(snapshot.layers[0]!.featureCollection.features).toHaveLength(1);
    expect(snapshot.layers[0]!.featureCollection.features[0]!.geometry).toEqual(
      {
        type: "Point",
        coordinates: [-73, 40],
      },
    );
    expect(
      getBlockers({
        config,
        settings: {
          version: 1,
          slices: {
            [primary.dataset.id]: {
              mode: "custom",
              columns: ["lat", "lon"],
              rowFilters: [],
            },
          },
        },
      }),
    ).toContainEqual({
      kind: "map_shows_held_back_data",
      mapName: primary.map.name,
      datasetId: primary.dataset.id,
      datasetName: primary.dataset.name,
      reason: "columns",
      columnNames: ["availability"],
    });
    expect(
      getBlockers({
        config,
        settings: {
          version: 1,
          slices: {
            [primary.dataset.id]: {
              mode: "custom",
              columns: ["lat", "lon", "availability"],
              rowFilters: [],
            },
          },
        },
      }),
    ).toEqual([]);
  });
});
