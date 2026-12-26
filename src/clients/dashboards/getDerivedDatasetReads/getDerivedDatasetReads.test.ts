import { describe, expect, it } from "vitest";
import {
  createConceptPublicationFixture,
  createMapPublicationFixture,
} from "@/clients/__tests__/mapPublication.fixtures";
import { getDerivedDatasetReads } from "@/clients/dashboards/getDerivedDatasetReads/getDerivedDatasetReads";

describe("getDerivedDatasetReads", () => {
  const root = createMapPublicationFixture({ name: "Summary" });
  const middle = createMapPublicationFixture({ name: "Intermediate" });
  const source = createMapPublicationFixture({ name: "Records" });
  const concept = createConceptPublicationFixture(source);
  const metadata = {
    datasets: [
      { ...root.dataset, sourceType: "virtual" as const },
      { ...middle.dataset, sourceType: "virtual" as const },
      source.dataset,
    ],
    datasetColumns: [
      ...root.datasetColumns,
      ...middle.datasetColumns,
      ...source.datasetColumns,
    ],
    conceptAttributes: concept.conceptAttributes,
    placesDatasetIds: new Set([root.dataset.id]),
    virtualSqlByDatasetId: new Map(),
  };

  it.each([
    {
      sql: `SELECT lat, lon, notes FROM "${source.dataset.id}"`,
      columns: ["lat", "lon", "notes"],
    },
    {
      sql: `SELECT lat, lon, 'Label' AS notes FROM "${source.dataset.id}"`,
      columns: ["lat", "lon"],
    },
    { sql: `SELECT * FROM "${source.dataset.id}"`, columns: "unknown" },
    {
      sql: `SELECT lat AS value FROM "${source.dataset.id}" WHERE value > 0`,
      columns: ["lat"],
    },
  ])("preserves the source fields read by $sql", ({ sql, columns }) => {
    const derived = getDerivedDatasetReads({
      datasetIds: [root.dataset.id],
      metadata: {
        ...metadata,
        virtualSqlByDatasetId: new Map([[root.dataset.id, sql]]),
      },
      datasetColumnMappings: [],
    });
    expect(derived).toEqual([
      {
        datasetId: root.dataset.id,
        datasetName: "Summary",
        sourceReads: [
          {
            datasetId: source.dataset.id,
            datasetName: "Records",
            columnNames: columns,
            availableColumns: ["lat", "lon", "notes"],
          },
        ],
      },
    ]);
  });

  it("includes a source-preferred alias when its physical column exists", () => {
    const derived = getDerivedDatasetReads({
      datasetIds: [root.dataset.id],
      metadata: {
        ...metadata,
        datasetColumns: [
          ...metadata.datasetColumns,
          { ...source.datasetColumns[0]!, name: "value" },
        ],
        virtualSqlByDatasetId: new Map([
          [
            root.dataset.id,
            `SELECT lat AS value FROM "${source.dataset.id}" WHERE value > 0`,
          ],
        ]),
      },
      datasetColumnMappings: [],
    });
    expect(derived[0]?.sourceReads[0]?.columnNames).toEqual(["lat", "value"]);
  });

  it("includes every level of a derived source chain", () => {
    const derived = getDerivedDatasetReads({
      datasetIds: [root.dataset.id],
      metadata: {
        ...metadata,
        virtualSqlByDatasetId: new Map([
          [root.dataset.id, `SELECT * FROM "${middle.dataset.id}"`],
          [middle.dataset.id, `SELECT lat, lon FROM "${source.dataset.id}"`],
        ]),
      },
      datasetColumnMappings: [],
    });
    expect(
      derived[0]?.sourceReads.map(({ datasetId }) => {
        return datasetId;
      }),
    ).toEqual([middle.dataset.id, source.dataset.id]);
    expect(derived[0]?.sourceReads[1]?.columnNames).toEqual(["lat", "lon"]);
  });

  it("uses mapped datasets for a concept-backed source", () => {
    const derived = getDerivedDatasetReads({
      datasetIds: [root.dataset.id],
      metadata: {
        ...metadata,
        virtualSqlByDatasetId: new Map([
          [
            root.dataset.id,
            `SELECT lat, lon FROM "concept_${concept.layer.source.dataSource!.id}"`,
          ],
        ]),
      },
      datasetColumnMappings: concept.datasetColumnMappings,
    });
    expect(derived[0]?.sourceReads).toMatchObject([
      { datasetId: source.dataset.id, columnNames: "unknown" },
    ]);
  });

  it("terminates a cycle without listing the root as its own source", () => {
    const derived = getDerivedDatasetReads({
      datasetIds: [root.dataset.id],
      metadata: {
        ...metadata,
        virtualSqlByDatasetId: new Map([
          [root.dataset.id, `SELECT * FROM "${middle.dataset.id}"`],
          [middle.dataset.id, `SELECT * FROM "${root.dataset.id}"`],
        ]),
      },
      datasetColumnMappings: [],
    });
    expect(
      derived[0]?.sourceReads.map(({ datasetId }) => {
        return datasetId;
      }),
    ).toEqual([middle.dataset.id]);
  });

  it("refuses SQL with no inspectable source identities", () => {
    expect(() => {
      return getDerivedDatasetReads({
        datasetIds: [root.dataset.id],
        metadata: {
          ...metadata,
          virtualSqlByDatasetId: new Map([
            [root.dataset.id, "SELECT * FROM query_table(name)"],
          ]),
        },
        datasetColumnMappings: [],
      });
    }).toThrow("Cannot determine dataset query dependencies.");
  });
});
