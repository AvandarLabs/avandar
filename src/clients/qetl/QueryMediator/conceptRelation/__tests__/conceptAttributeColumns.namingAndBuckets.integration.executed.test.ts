/**
 * Executed tests for `makeConceptAttributeColumnsFromMetadata`: duplicate and
 * reserved column name suffixing, and per-period bucketed columns.
 */
import { describe, expect, it } from "vitest";
import {
  AGE,
  AGE_MAPPING,
  AGE_PER_MONTH,
  buildAgePerMonthMapping,
  buildAttribute,
  buildMapping,
  buildMetadata,
  buildMetadataWithColumns,
  buildTypedColumn,
  DATASET_A,
  OTHER_DATASET_DATE,
  PERSON_ID,
  PERSON_ID_MAPPING,
  queryConceptFieldAsJson,
  queryConceptMetadata,
  SEEN_ON,
  TAG_COLUMN,
} from "@/clients/qetl/QueryMediator/conceptRelation/__tests__/conceptAttributeColumns.fixtures";
import { makeConceptAttributeColumnsFromMetadata } from "@/clients/qetl/QueryMediator/conceptRelation/makeConceptAttributeColumnsFromMetadata";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetColumnMapping } from "$/models/ontology/AttributeMapping/DatasetColumnMapping/DatasetColumnMapping.types";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";

describe("makeConceptAttributeColumnsFromMetadata naming and buckets", () => {
  it("suffixes a duplicate attribute name instead of emitting it twice", async () => {
    const duplicate = buildAttribute({
      name: "age",
      id: "attr-age-2" as ConceptAttribute.Id,
    });
    const duplicateMapping = buildMapping({
      attributeName: "age",
      datasetId: DATASET_A,
      columnName: "age_years",
    });
    const metadata = buildMetadata({
      attributes: [PERSON_ID, AGE, duplicate],
      mappings: [PERSON_ID_MAPPING, AGE_MAPPING],
    });
    metadata.mappings.push({
      ...duplicateMapping.mapping,
      id: "map-age-2" as DatasetColumnMapping["id"],
      conceptAttributeId: duplicate.id,
    });

    const columns = makeConceptAttributeColumnsFromMetadata(metadata);
    const rows = await queryConceptMetadata(metadata);

    expect(columns.renamedColumns).toEqual([
      { attributeId: duplicate.id, requestedName: "age", emittedName: "age_2" },
    ]);
    expect(rows[0]).toEqual({
      external_id: "101",
      status: "Active",
      age: 41,
      age_2: 41,
      person_id: 101,
    });
  });

  it("names each column's attribute by id, through a duplicate-name suffix", () => {
    const duplicate = buildAttribute({
      name: "age",
      id: "attr-age-2" as ConceptAttribute.Id,
    });
    const metadata = buildMetadata({
      attributes: [PERSON_ID, AGE, duplicate],
      mappings: [PERSON_ID_MAPPING, AGE_MAPPING],
    });
    metadata.mappings.push({
      ...AGE_MAPPING.mapping,
      id: "map-age-2" as DatasetColumnMapping["id"],
      conceptAttributeId: duplicate.id,
    });

    const { attributeColumns } =
      makeConceptAttributeColumnsFromMetadata(metadata);

    expect(
      attributeColumns.map((column) => {
        return [column.attributeName, column.attributeId];
      }),
    ).toEqual([
      ["age", AGE.id],
      ["age_2", duplicate.id],
      ["person_id", PERSON_ID.id],
    ]);
  });

  it("suffixes an attribute named external_id so the record key keeps its name", async () => {
    const keyAttribute = buildAttribute({
      name: "external_id",
      isIdentifier: true,
    });
    const keyMapping = buildMapping({
      attributeName: "external_id",
      datasetId: DATASET_A,
      columnName: "person_id",
    });

    const rows = await queryConceptMetadata(
      buildMetadata({
        attributes: [keyAttribute, AGE],
        mappings: [keyMapping, AGE_MAPPING],
      }),
    );

    expect(rows[0]).toEqual({
      external_id: "101",
      status: "Active",
      age: 41,
      external_id_2: 101,
    });
  });

  it("suffixes an attribute named EXTERNAL_ID, since column names ignore case", async () => {
    const keyAttribute = buildAttribute({
      name: "EXTERNAL_ID",
      isIdentifier: true,
    });
    const keyMapping = buildMapping({
      attributeName: "EXTERNAL_ID",
      datasetId: DATASET_A,
      columnName: "person_id",
    });
    const metadata = buildMetadata({
      attributes: [keyAttribute, AGE],
      mappings: [keyMapping, AGE_MAPPING],
    });

    const { attributeColumns } =
      makeConceptAttributeColumnsFromMetadata(metadata);
    const rows = await queryConceptMetadata(metadata);

    expect(
      attributeColumns.map((column) => {
        return column.attributeName;
      }),
    ).toEqual(["age", "EXTERNAL_ID_2"]);
    expect(rows[0]).toEqual({
      external_id: "101",
      status: "Active",
      age: 41,
      EXTERNAL_ID_2: 101,
    });
  });

  it("suffixes attribute names that differ only by case", async () => {
    const upperAge = buildAttribute({
      name: "Age",
      id: "attr-Age" as ConceptAttribute.Id,
    });
    const upperAgeMapping = buildMapping({
      attributeName: "Age",
      datasetId: DATASET_A,
      columnName: "age_years",
    });
    const metadata = buildMetadata({
      attributes: [PERSON_ID, AGE, upperAge],
      mappings: [PERSON_ID_MAPPING, AGE_MAPPING, upperAgeMapping],
    });

    const { attributeColumns } =
      makeConceptAttributeColumnsFromMetadata(metadata);
    const rows = await queryConceptMetadata(metadata);

    expect(
      attributeColumns.map((column) => {
        return column.attributeName;
      }),
    ).toEqual(["age", "Age_2", "person_id"]);
    expect(rows[0]).toEqual({
      external_id: "101",
      status: "Active",
      age: 41,
      Age_2: 41,
      person_id: 101,
    });
  });

  it("suffixes an attribute named status so the built-in status keeps its name", async () => {
    const statusAttribute = buildAttribute({
      name: "status",
      mappingType: "manual_entry",
    });
    const metadata = buildMetadata({
      attributes: [PERSON_ID, statusAttribute],
      mappings: [PERSON_ID_MAPPING],
    });

    const columns = makeConceptAttributeColumnsFromMetadata(metadata);
    const rows = await queryConceptMetadata(metadata);

    expect(columns.renamedColumns).toEqual([
      {
        attributeId: statusAttribute.id,
        requestedName: "status",
        emittedName: "status_2",
      },
    ]);
    expect(rows[0]).toEqual({
      external_id: "101",
      status: "Active",
      status_2: null,
      person_id: 101,
    });
  });

  it("reads a per-month field through its date column", async () => {
    const rows = await queryConceptFieldAsJson({
      metadata: buildMetadataWithColumns({
        attributes: [PERSON_ID, AGE_PER_MONTH],
        mappings: [PERSON_ID_MAPPING, buildAgePerMonthMapping(SEEN_ON)],
        extraColumns: [SEEN_ON],
      }),
      fieldName: "age per month",
    });

    expect(
      rows.map((row) => {
        return [row.externalId, row.value];
      }),
    ).toEqual([
      [
        "101",
        [
          { bucket: "2026-01-01", value: 41 },
          { bucket: "2026-02-01", value: 42 },
        ],
      ],
      ["102", [{ bucket: "2026-01-01", value: 50 }]],
      ["103", []],
    ]);
  });

  it("emits a per-month field with no mapping as a typed empty list", async () => {
    const rows = await queryConceptFieldAsJson({
      metadata: buildMetadata({
        attributes: [PERSON_ID, AGE_PER_MONTH],
        mappings: [PERSON_ID_MAPPING],
      }),
      fieldName: "age per month",
    });

    expect(rows[0]).toEqual({
      externalId: "101",
      value: [],
      typeName: 'STRUCT(bucket DATE, "value" BIGINT)[]',
    });
  });

  it.each([
    ["names no date column", undefined, [], /names no date column/],
    ["names a date column that does not exist", SEEN_ON, [], /does not exist/],
    [
      "names a date column of another dataset",
      OTHER_DATASET_DATE,
      [OTHER_DATASET_DATE],
      /not of the dataset it reads/,
    ],
    [
      "names a column that is not a date or timestamp",
      TAG_COLUMN,
      [TAG_COLUMN],
      /not a date or timestamp/,
    ],
  ] as const)(
    "refuses a per-month field whose mapping %s",
    (_label, dateColumn, extraColumns, message) => {
      const metadata = buildMetadataWithColumns({
        attributes: [PERSON_ID, AGE_PER_MONTH],
        mappings: [PERSON_ID_MAPPING, buildAgePerMonthMapping(dateColumn)],
        extraColumns,
      });

      expect(() => {
        return makeConceptAttributeColumnsFromMetadata(metadata);
      }).toThrow(message);
    },
  );

  it("refuses a date column on a field without a period", () => {
    const metadata = buildMetadataWithColumns({
      attributes: [PERSON_ID, AGE],
      mappings: [
        PERSON_ID_MAPPING,
        {
          ...AGE_MAPPING,
          mapping: { ...AGE_MAPPING.mapping, bucketColumnId: SEEN_ON.id },
        },
      ],
      extraColumns: [SEEN_ON],
    });

    expect(() => {
      return makeConceptAttributeColumnsFromMetadata(metadata);
    }).toThrow(/has no period/);
  });

  it.each([
    ["a timestamp detected with a time zone", "TIMESTAMP_TZ", true],
    ["a column retyped to timestamp from text", "VARCHAR", false],
  ] as const)(
    "reads the date column's zone for %s",
    (_label, detectedDataType, isZoned) => {
      const visitedAt = {
        ...buildTypedColumn({
          datasetId: DATASET_A,
          columnName: "visited_at",
          dataType: "timestamp",
        }),
        detectedDataType,
      } as DatasetColumn.T;

      const { attributeColumns } = makeConceptAttributeColumnsFromMetadata(
        buildMetadataWithColumns({
          attributes: [PERSON_ID, AGE_PER_MONTH],
          mappings: [PERSON_ID_MAPPING, buildAgePerMonthMapping(visitedAt)],
          extraColumns: [visitedAt],
        }),
      );

      expect(
        attributeColumns.find((column) => {
          return column.attributeId === AGE_PER_MONTH.id;
        }),
      ).toMatchObject({ isBucketColumnZoned: isZoned });
    },
  );
});
