import {
  describe,
  expect,
  it,
} from "vitest";
import {
  uuid,
} from "$/lib/uuid";
import {
  QueryColumn,
} from "$/models/queries/QueryColumn/QueryColumn";
import {
  createMapPublicationFixture,
} from "@/clients/__tests__/mapPublication.fixtures";

import {
  getMapReads,
} from "./getMapDatasetReadsTestHelpers";

describe("getMapDatasetReads", () => {
it("uses unknown columns when a filter ID cannot be matched", () => {
    const { layer, dataset } = createMapPublicationFixture();
    expect(
      getMapReads([
        {
          ...layer,
          source: {
            ...layer.source,
            filters: {
              type: "group",
              combinator: "OR",
              rules: [
                {
                  type: "group",
                  combinator: "AND",
                  rules: [
                    {
                      type: "rule",
                      columnId: uuid<QueryColumn.Id>(),
                      operator: "=",
                      value: "Open",
                    },
                  ],
                },
              ],
            },
          },
        },
      ]),
    ).toEqual([{ datasetId: dataset.id, columnNames: "unknown" }]);
  });

it("uses unknown columns when a filter ID matches several source columns", () => {
    const { layer, dataset, datasetColumns } = createMapPublicationFixture();
    const column = QueryColumn.makeFromDatasetColumn(datasetColumns[2]!);
    expect(
      getMapReads([
        {
          ...layer,
          popup: { columnIds: [], action: undefined },
          source: {
            ...layer.source,
            sourceColumns: [
              column,
              { ...column, sourceColumnName: "availability" },
            ],
            filters: {
              type: "group",
              combinator: "AND",
              rules: [
                {
                  type: "rule",
                  columnId: column.id,
                  operator: "=",
                  value: "Open",
                },
              ],
            },
          },
        },
      ]),
    ).toEqual([{ datasetId: dataset.id, columnNames: "unknown" }]);
  });

it("uses the SQL source name for a projected column", () => {
    const { layer, dataset } = createMapPublicationFixture();
    expect(
      getMapReads([
        {
          ...layer,
          source: {
            ...layer.source,
            queryColumns: layer.source.queryColumns.map((column) => {
              return column.baseColumn.name === "lat"
                ? { ...column, sourceColumnName: "latitude" }
                : column;
            }),
          },
        },
      ]),
    ).toEqual([{ datasetId: dataset.id, columnNames: ["latitude", "lon"] }]);
  });

it.each(["SELECT * FROM districts", "SELECT * FROM reject_errors"])(
    "stops planning when relation identities are unavailable in %s",
    (sql) => {
      const { layer } = createMapPublicationFixture();
      expect(() => {
        return getMapReads([
          {
            ...layer,
            source: {
              ...layer.source,
              nestedSubquery: {
                type: "subquery",
                id: "inner",
                alias: "t",
                sql,
              },
            },
          },
        ]);
      }).toThrow("Cannot determine map query dependencies");
    },
  );

it("resolves nested relation names through CTEs and literal table queries", () => {
    const { layer, dataset } = createMapPublicationFixture();
    const contributor = createMapPublicationFixture();
    expect(
      getMapReads([
        {
          ...layer,
          source: {
            ...layer.source,
            nestedSubquery: {
              type: "subquery",
              id: "inner",
              alias: "t",
              sql: `WITH clinics AS (SELECT * FROM query_table('${contributor.dataset.id}')) SELECT * FROM clinics`,
            },
          },
        },
      ]),
    ).toEqual([
      { datasetId: dataset.id, columnNames: "unknown" },
      { datasetId: contributor.dataset.id, columnNames: "unknown" },
    ]);
  });
});
