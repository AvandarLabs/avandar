/**
 * Executed tests for `buildConceptViewSql`: value-picker rule output types,
 * collation, tie-breaking, and aggregate semantics across column types.
 */
import { describe, expect, it } from "vitest";
import { ValuePickerRule } from "$/models/ontology/ValuePickerRule/ValuePickerRule";
import { DuckDbDataTypeUtils } from "@/clients/DuckDbClient/DuckDbDataType";
import {
  DATASET_TYPED,
  TYPED_VIEW,
  TYPED_WORLD,
  withConceptView,
} from "@/clients/qetl/QueryMediator/conceptRelation/buildConceptViewSql/__tests__/buildConceptViewSql.fixtures";
import type { DuckDbDataType } from "$/models/datasets/DatasetColumn/DuckDbDataTypes";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { ConceptAttributeColumn } from "@/clients/qetl/QueryMediator/conceptRelation/buildConceptViewSql/buildConceptViewSql";

/** One single-value field over the typed dataset, and the type it reads. */
type TypedField = Readonly<{
  column: ConceptAttributeColumn;
  ruleType: ValuePickerRule.T;
  sourceDuckDbType: DuckDbDataType;
}>;

type TypedFieldOptions = {
  attributeName: string;
  selectColumnName: string;
  sourceDuckDbType: DuckDbDataType;
  ruleType: ValuePickerRule.T;
};

function _typedField(options: Readonly<TypedFieldOptions>): TypedField {
  return {
    ruleType: options.ruleType,
    sourceDuckDbType: options.sourceDuckDbType,
    column: {
      kind: "dataset_column",
      attributeId: `attr-${options.attributeName}` as ConceptAttribute.Id,
      attributeName: options.attributeName,
      selectColumnName: options.selectColumnName,
      datasetId: DATASET_TYPED,
      columnDataType: DuckDbDataTypeUtils.toAvaDataType(
        options.sourceDuckDbType,
      ),
      primaryKeyColumnName: "person_id",
      valuePickerRuleType: options.ruleType,
      valueShape: "single",
    },
  };
}

const TYPED_FIELDS: readonly TypedField[] = [
  _typedField({
    attributeName: "latest_seen",
    selectColumnName: "seen_on",
    sourceDuckDbType: "DATE",
    ruleType: "max",
  }),
  _typedField({
    attributeName: "earliest_time",
    selectColumnName: "seen_time",
    sourceDuckDbType: "TIME",
    ruleType: "min",
  }),
  _typedField({
    attributeName: "latest_seen_at",
    selectColumnName: "seen_at",
    sourceDuckDbType: "TIMESTAMP",
    ruleType: "max",
  }),
  _typedField({
    attributeName: "last_code",
    selectColumnName: "code",
    sourceDuckDbType: "VARCHAR",
    ruleType: "max",
  }),
  _typedField({
    attributeName: "first_code",
    selectColumnName: "code",
    sourceDuckDbType: "VARCHAR",
    ruleType: "min",
  }),
  _typedField({
    attributeName: "last_word",
    selectColumnName: "word",
    sourceDuckDbType: "VARCHAR",
    ruleType: "max",
  }),
  _typedField({
    attributeName: "first_word",
    selectColumnName: "word",
    sourceDuckDbType: "VARCHAR",
    ruleType: "min",
  }),
  _typedField({
    attributeName: "first_word_reversed",
    selectColumnName: "word_reversed",
    sourceDuckDbType: "VARCHAR",
    ruleType: "min",
  }),
  _typedField({
    attributeName: "last_word_reversed",
    selectColumnName: "word_reversed",
    sourceDuckDbType: "VARCHAR",
    ruleType: "max",
  }),
  _typedField({
    attributeName: "last_ref",
    selectColumnName: "ref",
    sourceDuckDbType: "UUID",
    ruleType: "max",
  }),
  _typedField({
    attributeName: "most_visits",
    selectColumnName: "visits",
    sourceDuckDbType: "BIGINT",
    ruleType: "max",
  }),
  _typedField({
    attributeName: "code_count",
    selectColumnName: "code",
    sourceDuckDbType: "VARCHAR",
    ruleType: "count",
  }),
  _typedField({
    attributeName: "total_visits",
    selectColumnName: "visits",
    sourceDuckDbType: "BIGINT",
    ruleType: "sum",
  }),
  _typedField({
    attributeName: "average_weight",
    selectColumnName: "weight",
    sourceDuckDbType: "DOUBLE",
    ruleType: "avg",
  }),
];

const TYPED_COLUMNS: readonly ConceptAttributeColumn[] = TYPED_FIELDS.map(
  (field) => {
    return field.column;
  },
);

/** The typed view's DuckDB column types, by column name. */
async function _describeTypedView(): Promise<Record<string, string>> {
  return await withConceptView({
    world: TYPED_WORLD,
    attributeColumns: TYPED_COLUMNS,
    run: async (connection) => {
      const reader = await connection.runAndReadAll(`DESCRIBE "${TYPED_VIEW}"`);
      return Object.fromEntries(
        reader.getRowObjectsJson().map((row) => {
          return [String(row.column_name), String(row.column_type)];
        }),
      );
    },
  });
}

/** The typed view's rows in DuckDB's JSON form. */
async function _queryTypedView(): Promise<Array<Record<string, unknown>>> {
  return await withConceptView({
    world: TYPED_WORLD,
    attributeColumns: TYPED_COLUMNS,
    run: async (connection) => {
      const reader = await connection.runAndReadAll(
        `SELECT * FROM "${TYPED_VIEW}" ORDER BY external_id`,
      );
      return reader.getRowObjectsJson();
    },
  });
}

describe("buildConceptViewSql value rule output types", () => {
  it("emits each rule's output type as the view column's type", async () => {
    expect(await _describeTypedView()).toMatchObject({
      latest_seen: "DATE",
      earliest_time: "TIME",
      latest_seen_at: "TIMESTAMP",
      last_code: "VARCHAR",
      first_code: "VARCHAR",
      most_visits: "BIGINT",
      code_count: "BIGINT",
      total_visits: "DOUBLE",
      average_weight: "DOUBLE",
    });
  });

  it("emits the type the rule table declares for every rule", async () => {
    const describedTypes = await _describeTypedView();

    const actual = Object.fromEntries(
      TYPED_FIELDS.map((field) => {
        const describedType = describedTypes[field.column.attributeName];
        return [
          field.column.attributeName,
          DuckDbDataTypeUtils.toAvaDataType(describedType as DuckDbDataType),
        ];
      }),
    );
    const expected = Object.fromEntries(
      TYPED_FIELDS.map((field) => {
        return [
          field.column.attributeName,
          ValuePickerRule.getOutputDataType({
            ruleType: field.ruleType,
            columnDataType: DuckDbDataTypeUtils.toAvaDataType(
              field.sourceDuckDbType,
            ),
          }),
        ];
      }),
    );

    expect(actual).toEqual(expected);
  });

  it("takes the latest date and timestamp and the earliest time, ignoring NULLs", async () => {
    const [p1, p2, p3] = await _queryTypedView();

    expect([p1?.latest_seen, p1?.latest_seen_at, p1?.earliest_time]).toEqual([
      "2024-03-01",
      "2024-03-09 17:30:00",
      "08:00:00",
    ]);
    expect([p2?.latest_seen, p3?.latest_seen]).toEqual([null, null]);
  });

  it("compares text alphabetically under max and min, so '9' still beats '10'", async () => {
    const [p1] = await _queryTypedView();

    expect([p1?.last_code, p1?.first_code]).toEqual(["9", "10"]);
  });

  it("ignores case and accents when comparing text, and returns the original value", async () => {
    const [p1] = await _queryTypedView();

    // Byte order would give "Ángel" for max and "Apple" for min.
    expect([p1?.last_word, p1?.first_word]).toEqual(["Zebra", "Ángel"]);
  });

  it("breaks an alphabetical tie by the value in the rule's direction", async () => {
    const [, p2] = await _queryTypedView();

    expect([p2?.last_word, p2?.first_word]).toEqual(["apple", "Apple"]);
  });

  it("breaks the tie the same way whichever tied row comes first", async () => {
    const [, p2] = await _queryTypedView();

    expect([p2?.last_word_reversed, p2?.first_word_reversed]).toEqual([
      "apple",
      "Apple",
    ]);
  });

  it("compares a column that DuckDB does not store as VARCHAR, such as a UUID", async () => {
    const [p1] = await _queryTypedView();

    expect(p1?.last_ref).toBe("00000000-0000-4000-8000-000000000002");
  });

  it("counts the non-NULL values, and zero for a record no row matches", async () => {
    const rows = await _queryTypedView();

    expect(
      rows.map((row) => {
        return row.code_count;
      }),
    ).toEqual(["2", "0", "0"]);
  });

  it("sums whole numbers into a decimal and skips NULLs", async () => {
    const [p1, p2] = await _queryTypedView();

    expect(p1?.total_visits).toBe(6);
    expect(p2?.total_visits).toBeNull();
  });

  it("averages the non-NULL values", async () => {
    const [p1] = await _queryTypedView();

    expect(p1?.average_weight).toBe(2);
  });

  it("keeps a whole number whole under max, even when two rows tie", async () => {
    const [p1] = await _queryTypedView();

    expect(p1?.most_visits).toBe("3");
  });
});
