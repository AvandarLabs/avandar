import { describe, expect, it } from "vitest";
import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias.ts";

const DATASET_B = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  name: "Cholera cases",
};
const CONCEPT_B = {
  id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  name: "Case",
};
const FIELD_A_ID = "11111111-1111-4111-8111-111111111111";
const FIELD_B_ID = "22222222-2222-4222-8222-222222222222";

describe("SqlTableAlias.formatSchemaBlock", () => {
  it("lists alias, label, and columns without dataset UUIDs", () => {
    const aliases = SqlTableAlias.fromDatasets([DATASET_B]);
    const block = SqlTableAlias.formatSchemaBlock({
      aliases,
      columns: [
        {
          dataset_id: DATASET_B.id,
          name: "case_id",
          data_type: "string",
        },
        {
          dataset_id: DATASET_B.id,
          name: "onset_date",
          data_type: "date",
        },
      ],
    });

    expect(block).toContain("- t0: Cholera cases (case_id, onset_date)");
    expect(block).not.toContain(DATASET_B.id);
  });

  it("lists a coded column's codes beside its name", () => {
    const aliases = SqlTableAlias.fromDatasets([DATASET_B]);
    const block = SqlTableAlias.formatSchemaBlock({
      aliases,
      columns: [
        {
          dataset_id: DATASET_B.id,
          name: "GENDER",
          data_type: "bigint",
          codes: {
            direction: "decode",
            pairs: [
              {
                code: "1",
                label: "Male",
                acceptedSpellings: [],
                isMissing: false,
              },
              {
                code: "2",
                label: "Female",
                acceptedSpellings: [],
                isMissing: false,
              },
            ],
          },
        },
        { dataset_id: DATASET_B.id, name: "county", data_type: "varchar" },
      ],
    });

    expect(block).toContain(
      "- t0: Cholera cases (GENDER [1=Male, 2=Female], county)",
    );
  });

  it("quotes a code or label holding a bracket inside a column's list", () => {
    const aliases = SqlTableAlias.fromDatasets([DATASET_B]);
    const block = SqlTableAlias.formatSchemaBlock({
      aliases,
      columns: [
        {
          dataset_id: DATASET_B.id,
          name: "grade",
          data_type: "varchar",
          codes: {
            direction: "decode",
            pairs: [
              {
                code: "[A]",
                label: "Top] grade",
                acceptedSpellings: [],
                isMissing: false,
              },
            ],
          },
        },
      ],
    });

    expect(block).toContain('(grade ["[A]"="Top] grade"])');
  });

  it("names columns past the code-list budget without their lists", () => {
    const pairs = Array.from({ length: 30 }, (_, index) => {
      return {
        code: String(index),
        label: `Label number ${index}`,
        acceptedSpellings: [],
        isMissing: false,
      };
    });
    const aliases = SqlTableAlias.fromDatasets([DATASET_B]);
    const block = SqlTableAlias.formatSchemaBlock({
      aliases,
      columns: Array.from({ length: 20 }, (_, index) => {
        return {
          dataset_id: DATASET_B.id,
          name: `coded_${index}`,
          data_type: "bigint",
          codes: { direction: "decode" as const, pairs },
        };
      }),
    });

    expect(block).toContain("coded_0 [0=Label number 0");
    expect(block).toMatch(/, coded_19\)/);
    expect(block).toMatch(/\n\(and \d+ more columns with code lists\)$/);
    expect(block.length).toBeLessThan(5000);
  });

  it("lists concept attribute names without concept UUIDs", () => {
    const aliases = SqlTableAlias.fromConcepts([CONCEPT_B]);
    const block = SqlTableAlias.formatSchemaBlock({
      aliases,
      columns: [],
      conceptAttributes: [
        { concept_id: CONCEPT_B.id, name: "onset_date" },
        { concept_id: CONCEPT_B.id, name: "status" },
      ],
    });

    expect(block).toContain("- c0: Case (onset_date, status)");
    expect(block).not.toContain(CONCEPT_B.id);
  });

  it("marks a field that keeps every value as a list", () => {
    const aliases = SqlTableAlias.fromConcepts([
      { id: CONCEPT_B.id, name: "Measles case" },
    ]);
    const block = SqlTableAlias.formatSchemaBlock({
      aliases,
      columns: [],
      conceptAttributes: [
        { concept_id: CONCEPT_B.id, name: "age" },
        { concept_id: CONCEPT_B.id, name: "Symptoms", is_array: true },
      ],
    });

    expect(block).toBe("- c0: Measles case (age, Symptoms (list))");
  });

  it("lists a field named like the record key under its suffixed column", () => {
    const aliases = SqlTableAlias.fromConcepts([CONCEPT_B]);
    const block = SqlTableAlias.formatSchemaBlock({
      aliases,
      columns: [],
      conceptAttributes: [
        { id: FIELD_A_ID, concept_id: CONCEPT_B.id, name: "external_id" },
        { id: FIELD_B_ID, concept_id: CONCEPT_B.id, name: "district" },
      ],
    });

    expect(block).toBe(
      '- c0: Case (external_id_2 (field "external_id"), district)',
    );
  });

  it("lists two fields whose names differ only by case under distinct columns", () => {
    const aliases = SqlTableAlias.fromConcepts([CONCEPT_B]);
    const block = SqlTableAlias.formatSchemaBlock({
      aliases,
      columns: [],
      conceptAttributes: [
        { id: FIELD_A_ID, concept_id: CONCEPT_B.id, name: "Age" },
        { id: FIELD_B_ID, concept_id: CONCEPT_B.id, name: "age" },
      ],
    });

    expect(block).toBe('- c0: Case (Age_2 (field "Age"), age)');
  });

  it("keeps the list marker on a field listed under a suffixed column", () => {
    const aliases = SqlTableAlias.fromConcepts([CONCEPT_B]);
    const block = SqlTableAlias.formatSchemaBlock({
      aliases,
      columns: [],
      conceptAttributes: [
        {
          id: FIELD_A_ID,
          concept_id: CONCEPT_B.id,
          name: "external_id",
          is_array: true,
        },
        {
          id: FIELD_B_ID,
          concept_id: CONCEPT_B.id,
          name: "Symptoms",
          is_array: true,
        },
      ],
    });

    expect(block).toBe(
      '- c0: Case (external_id_2 (list, field "external_id"), Symptoms (list))',
    );
  });

  it("lists the bare name for a field cached without an id", () => {
    const aliases = SqlTableAlias.fromConcepts([CONCEPT_B]);
    const block = SqlTableAlias.formatSchemaBlock({
      aliases,
      columns: [],
      conceptAttributes: [{ concept_id: CONCEPT_B.id, name: "external_id" }],
    });

    expect(block).toBe("- c0: Case (external_id)");
  });

  it("lists a case type's statuses in position order after its attributes", () => {
    const aliases = SqlTableAlias.fromConcepts([
      { id: CONCEPT_B.id, name: "Cholera case" },
    ]);
    const block = SqlTableAlias.formatSchemaBlock({
      aliases,
      columns: [],
      conceptAttributes: [
        { concept_id: CONCEPT_B.id, name: "age" },
        { concept_id: CONCEPT_B.id, name: "district" },
      ],
      conceptStatuses: [
        { concept_id: CONCEPT_B.id, name: "Ruled out", position: 2 },
        { concept_id: CONCEPT_B.id, name: "Suspected", position: 0 },
        { concept_id: CONCEPT_B.id, name: "Confirmed", position: 1 },
      ],
    });

    expect(block).toBe(
      "- c0: Cholera case (age, district, status: Suspected | Confirmed | Ruled out)",
    );
  });

  it("lists the status field alone for a case type with no attributes", () => {
    const aliases = SqlTableAlias.fromConcepts([CONCEPT_B]);
    const block = SqlTableAlias.formatSchemaBlock({
      aliases,
      columns: [],
      conceptStatuses: [
        { concept_id: CONCEPT_B.id, name: "Active", position: 0 },
        { concept_id: CONCEPT_B.id, name: "Inactive", position: 1 },
      ],
    });

    expect(block).toBe("- c0: Case (status: Active | Inactive)");
  });
});

describe("SqlTableAlias.formatListFieldNote", () => {
  it("explains list SQL only when a field is a list", () => {
    expect(
      SqlTableAlias.formatListFieldNote([
        { concept_id: CONCEPT_B.id, name: "Symptoms", is_array: true },
      ]),
    ).toContain("list_contains(\"field\", 'value')");
    expect(
      SqlTableAlias.formatListFieldNote([
        { concept_id: CONCEPT_B.id, name: "age" },
      ]),
    ).toBe("");
  });
});

const PER_MONTH_SCHEMA = {
  aliases: SqlTableAlias.fromSchema({
    datasets: [],
    concepts: [{ id: "concept-visits", name: "Patient" }],
  }),
  columns: [],
  conceptAttributes: [
    { concept_id: "concept-visits", name: "Name" },
    {
      concept_id: "concept-visits",
      name: "Temperature",
      is_array: true,
      bucket_grain: "month",
      data_type: "double",
    },
  ],
};

describe("SqlTableAlias and per-period fields", () => {
  it("writes a per-month field with the struct its entries hold", () => {
    expect(SqlTableAlias.formatSchemaBlock(PER_MONTH_SCHEMA)).toBe(
      "- c0: Patient (Name, Temperature [per month: STRUCT(bucket DATE, value DOUBLE)[]])",
    );
  });

  it("leaves the value type as T when a cached field has no data type", () => {
    expect(
      SqlTableAlias.formatSchemaBlock({
        ...PER_MONTH_SCHEMA,
        conceptAttributes: [
          {
            concept_id: "concept-visits",
            name: "Temperature",
            is_array: true,
            bucket_grain: "month",
          },
        ],
      }),
    ).toBe(
      "- c0: Patient (Temperature [per month: STRUCT(bucket DATE, value T)[]])",
    );
  });

  it("keeps a renamed per-period field's own name beside its column name", () => {
    expect(
      SqlTableAlias.formatSchemaBlock({
        ...PER_MONTH_SCHEMA,
        conceptAttributes: [
          {
            id: FIELD_A_ID,
            concept_id: "concept-visits",
            name: "external_id",
            is_array: true,
            bucket_grain: "week",
            data_type: "varchar",
          },
        ],
      }),
    ).toBe(
      '- c0: Patient (external_id_2 [per week: STRUCT(bucket DATE, value VARCHAR)[]] (field "external_id"))',
    );
  });

  it("explains how to unnest a per-period field only when the schema has one", () => {
    expect(
      SqlTableAlias.formatBucketedFieldNote(PER_MONTH_SCHEMA.conceptAttributes),
    ).toContain('UNNEST(c."Temperature") AS p(entry)');
    expect(
      SqlTableAlias.formatBucketedFieldNote([
        { concept_id: "concept-visits", name: "Name" },
      ]),
    ).toBe("");
  });

  it("does not give a per-period field the plain list note", () => {
    expect(
      SqlTableAlias.formatListFieldNote(PER_MONTH_SCHEMA.conceptAttributes),
    ).toBe("");
  });
});
