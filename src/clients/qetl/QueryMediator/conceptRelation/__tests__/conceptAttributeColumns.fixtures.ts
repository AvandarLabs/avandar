import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { prop } from "@avandar/utils";
import { getRowNumberedViewName } from "@/clients/DuckDbClient/duckDbSqlText";
import { buildConceptViewSql } from "@/clients/qetl/QueryMediator/conceptRelation/buildConceptViewSql/buildConceptViewSql";
import { makeConceptAttributeColumnsFromMetadata } from "@/clients/qetl/QueryMediator/conceptRelation/makeConceptAttributeColumnsFromMetadata";
import { withDuckDb } from "../../../../../../tests/integration/queries/executedDuckDb";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetColumnMapping } from "$/models/ontology/AttributeMapping/DatasetColumnMapping/DatasetColumnMapping.types";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { ConceptRelationMetadata } from "@/clients/qetl/QueryMediator/conceptRelation/makeConceptAttributeColumnsFromMetadata";
import type { DuckDBConnection } from "@duckdb/node-api";

/** Dataset a available to concept relation tests. */
export const DATASET_A = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa" as Dataset.Id;
/** Dataset b available to concept relation tests. */
export const DATASET_B = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb" as Dataset.Id;
/** Concept view available to concept relation tests. */
export const CONCEPT_VIEW = "concept_cccccccc-3333-4333-8333-cccccccccccc";
/** Spine available to concept relation tests. */
export const SPINE = `${CONCEPT_VIEW}__individuals`;

/** Builds one concept attribute with ids derived from its name. */
export function buildAttribute(
  overrides: Readonly<Partial<ConceptAttribute.T> & { name: string }>,
): ConceptAttribute.T {
  return {
    __type: "ConceptAttribute",
    id: (overrides.id ?? `attr-${overrides.name}`) as ConceptAttribute.Id,
    conceptId:
      "cccccccc-3333-4333-8333-cccccccccccc" as ConceptAttribute.T["conceptId"],
    workspaceId:
      "wwwwwwww-4444-4444-8444-wwwwwwwwwwww" as ConceptAttribute.T["workspaceId"],
    description: undefined,
    createdAt: "2026-08-19T00:00:00Z",
    updatedAt: "2026-08-19T00:00:00Z",
    dataType: "varchar",
    mappingType: "dataset_column",
    isLabel: false,
    isIdentifier: false,
    allowManualEdit: false,
    isArray: false,
    bucketGrain: undefined,
    ...overrides,
  };
}

/** One mapping paired with the dataset column it names. */
export type MappedColumn = {
  mapping: DatasetColumnMapping;
  datasetColumn: DatasetColumn.T;
};

/** Inputs for `buildMapping`. */
export type BuildMappingOptions = {
  attributeName: string;
  datasetId: Dataset.Id;
  columnName: string;
  ruleType?: DatasetColumnMapping["valuePickerRuleType"];
  columnDataType?: AvaDataType.T;
};

/** Builds one dataset-column mapping, plus the dataset column it names. */
export function buildMapping(
  options: Readonly<BuildMappingOptions>,
): MappedColumn {
  const datasetColumnId =
    `col-${options.datasetId}-${options.columnName}` as DatasetColumn.Id;
  return {
    mapping: {
      id: `map-${options.attributeName}` as DatasetColumnMapping["id"],
      workspaceId:
        "wwwwwwww-4444-4444-8444-wwwwwwwwwwww" as DatasetColumnMapping["workspaceId"],
      type: "dataset_column",
      conceptAttributeId:
        `attr-${options.attributeName}` as ConceptAttribute.Id,
      valuePickerRuleType: options.ruleType ?? "first",
      datasetId: options.datasetId,
      datasetColumnId,
      bucketColumnId: undefined,
      createdAt: "2026-08-19T00:00:00Z",
      updatedAt: "2026-08-19T00:00:00Z",
    },
    datasetColumn: {
      id: datasetColumnId,
      name: options.columnName,
      datasetId: options.datasetId,
      dataType: options.columnDataType ?? "bigint",
    } as DatasetColumn.T,
  };
}

/** Assembles the metadata a concept's columns are derived from. */
export function buildMetadata(
  options: Readonly<{
    attributes: readonly ConceptAttribute.T[];
    mappings: readonly MappedColumn[];
  }>,
): ConceptRelationMetadata {
  return {
    attributes: [...options.attributes],
    mappings: options.mappings.map(prop("mapping")),
    datasetColumnsById: Object.fromEntries(
      options.mappings.map((entry) => {
        return [entry.datasetColumn.id, entry.datasetColumn];
      }),
    ),
  };
}

/** `buildMetadata` plus dataset columns no mapping reads as its value. */
export function buildMetadataWithColumns(
  options: Readonly<{
    attributes: readonly ConceptAttribute.T[];
    mappings: readonly MappedColumn[];
    extraColumns: readonly DatasetColumn.T[];
  }>,
): ConceptRelationMetadata {
  const metadata = buildMetadata(options);
  return {
    ...metadata,
    datasetColumnsById: {
      ...metadata.datasetColumnsById,
      ...Object.fromEntries(
        options.extraColumns.map((column) => {
          return [column.id, column];
        }),
      ),
    },
  };
}

/** A dataset column with a type, which column resolution checks. */
export function buildTypedColumn(
  options: Readonly<{
    datasetId: Dataset.Id;
    columnName: string;
    dataType: DatasetColumn.T["dataType"];
  }>,
): DatasetColumn.T {
  return {
    id: `col-${options.datasetId}-${options.columnName}` as DatasetColumn.Id,
    name: options.columnName,
    datasetId: options.datasetId,
    dataType: options.dataType,
  } as DatasetColumn.T;
}

/** Person ID available to concept relation tests. */
export const PERSON_ID = buildAttribute({
  name: "person_id",
  isIdentifier: true,
});
/** Household ID available to concept relation tests. */
export const HOUSEHOLD_ID = buildAttribute({
  name: "hh_id",
  isIdentifier: true,
});
/** Age available to concept relation tests. */
export const AGE = buildAttribute({ name: "age", dataType: "bigint" });
/** Region available to concept relation tests. */
export const REGION = buildAttribute({ name: "region" });
/** Tags available to concept relation tests. */
export const TAGS = buildAttribute({ name: "tags", isArray: true });
/** Note available to concept relation tests. */
export const NOTE = buildAttribute({
  name: "note",
  mappingType: "manual_entry",
});

/** Person ID mapping available to concept relation tests. */
export const PERSON_ID_MAPPING = buildMapping({
  attributeName: "person_id",
  datasetId: DATASET_A,
  columnName: "person_id",
});
/** Household ID mapping available to concept relation tests. */
export const HOUSEHOLD_ID_MAPPING = buildMapping({
  attributeName: "hh_id",
  datasetId: DATASET_B,
  columnName: "hh_id",
});
/** Age mapping available to concept relation tests. */
export const AGE_MAPPING = buildMapping({
  attributeName: "age",
  datasetId: DATASET_A,
  columnName: "age_years",
});
/** Region mapping available to concept relation tests. */
export const REGION_MAPPING = buildMapping({
  attributeName: "region",
  datasetId: DATASET_B,
  columnName: "region_name",
  ruleType: "most_frequent",
});
/** Tags mapping available to concept relation tests. */
export const TAGS_MAPPING = buildMapping({
  attributeName: "tags",
  datasetId: DATASET_A,
  columnName: "tag",
});

/** Age per month available to concept relation tests. */
export const AGE_PER_MONTH = buildAttribute({
  name: "age per month",
  dataType: "bigint",
  isArray: true,
  bucketGrain: "month",
});
/** Seen on available to concept relation tests. */
export const SEEN_ON = buildTypedColumn({
  datasetId: DATASET_A,
  columnName: "seen_on",
  dataType: "date",
});
/** Tag column available to concept relation tests. */
export const TAG_COLUMN = buildTypedColumn({
  datasetId: DATASET_A,
  columnName: "tag",
  dataType: "varchar",
});
/** Other dataset date available to concept relation tests. */
export const OTHER_DATASET_DATE = buildTypedColumn({
  datasetId: DATASET_B,
  columnName: "seen_on",
  dataType: "date",
});

/** The per-month field's mapping: the monthly max of `age_years`. */
export function buildAgePerMonthMapping(
  dateColumn: DatasetColumn.T | undefined,
): MappedColumn {
  const mapped = buildMapping({
    attributeName: "age per month",
    datasetId: DATASET_A,
    columnName: "age_years",
    ruleType: "max",
  });
  return {
    ...mapped,
    mapping: { ...mapped.mapping, bucketColumnId: dateColumn?.id },
  };
}

/** Full concept available to concept relation tests. */
export const FULL_CONCEPT = buildMetadata({
  attributes: [PERSON_ID, HOUSEHOLD_ID, AGE, REGION, TAGS, NOTE],
  mappings: [
    PERSON_ID_MAPPING,
    HOUSEHOLD_ID_MAPPING,
    AGE_MAPPING,
    REGION_MAPPING,
    TAGS_MAPPING,
  ],
});

/** Seeds two contributing parquet datasets with `ava_rows_` views and spine. */
export async function seedConceptAttributeWorld(
  connection: DuckDBConnection,
): Promise<void> {
  const runId = randomUUID();
  const pathA = join(tmpdir(), `ava-concept-columns-a-${runId}.parquet`);
  const pathB = join(tmpdir(), `ava-concept-columns-b-${runId}.parquet`);

  await connection.run(`
    COPY (
      SELECT * FROM (VALUES
        (101, 41, 'blue', DATE '2026-01-05'),
        (101, 42, 'green', DATE '2026-02-10'),
        (102, 50, 'red', DATE '2026-01-20')
      ) AS t(person_id, age_years, tag, seen_on)
    ) TO '${pathA}' (FORMAT parquet)
  `);
  await connection.run(`
    COPY (
      SELECT * FROM (VALUES
        ('101', 'North'),
        ('102', 'South'),
        ('102', 'East')
      ) AS t(hh_id, region_name)
    ) TO '${pathB}' (FORMAT parquet)
  `);
  await connection.run(`
    CREATE VIEW "${DATASET_A}" AS SELECT * FROM read_parquet('${pathA}');
    CREATE VIEW "${DATASET_B}" AS SELECT * FROM read_parquet('${pathB}');
    CREATE VIEW "${getRowNumberedViewName(DATASET_A)}" AS
      SELECT * FROM read_parquet('${pathA}', file_row_number = true);
    CREATE VIEW "${getRowNumberedViewName(DATASET_B)}" AS
      SELECT * FROM read_parquet('${pathB}', file_row_number = true);
    CREATE TABLE "${SPINE}" AS
      SELECT
        CAST(external_id AS VARCHAR) AS external_id,
        CAST(status AS VARCHAR) AS status
      FROM (VALUES ('101', 'Active'), ('102', 'Active'), ('103', 'Inactive'))
        AS t(external_id, status);
  `);
}

/** Normalizes DuckDB bigint and list wrappers into plain JS values. */
export function normalizeDuckDbRow(
  row: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => {
      if (typeof value === "bigint") {
        return [key, Number(value)];
      }
      if (value !== null && typeof value === "object" && "items" in value) {
        return [key, (value as { items: unknown[] }).items];
      }
      return [key, value];
    }),
  );
}

/** Derives columns from metadata, creates the view, and returns its rows. */
export async function queryConceptMetadata(
  metadata: Readonly<ConceptRelationMetadata>,
): Promise<Array<Record<string, unknown>>> {
  const { attributeColumns } =
    makeConceptAttributeColumnsFromMetadata(metadata);
  return await withDuckDb(async (connection) => {
    await seedConceptAttributeWorld(connection);
    await connection.run(
      buildConceptViewSql({
        viewName: CONCEPT_VIEW,
        spineTableName: SPINE,
        attributeColumns,
      }),
    );
    const reader = await connection.runAndReadAll(
      `SELECT * FROM "${CONCEPT_VIEW}" ORDER BY external_id`,
    );
    return reader.getRowObjects().map(normalizeDuckDbRow);
  });
}

/** Builds the view from metadata and reads one field as JSON per record. */
export async function queryConceptFieldAsJson(
  options: Readonly<{ metadata: ConceptRelationMetadata; fieldName: string }>,
): Promise<Array<{ externalId: string; value: unknown; typeName: string }>> {
  const { attributeColumns } = makeConceptAttributeColumnsFromMetadata(
    options.metadata,
  );
  return await withDuckDb(async (connection) => {
    await seedConceptAttributeWorld(connection);
    await connection.run(
      buildConceptViewSql({
        viewName: CONCEPT_VIEW,
        spineTableName: SPINE,
        attributeColumns,
      }),
    );
    const reader = await connection.runAndReadAll(`
      SELECT
        external_id,
        CAST(to_json("${options.fieldName}") AS VARCHAR) AS field_json,
        typeof("${options.fieldName}") AS type_name
      FROM "${CONCEPT_VIEW}"
      ORDER BY external_id
    `);
    return reader.getRowObjectsJson().map((row) => {
      return {
        externalId: String(row.external_id),
        value: JSON.parse(String(row.field_json)),
        typeName: String(row.type_name),
      };
    });
  });
}
