import { describe, expect, it } from "vitest";
import { ChatSuggestionColumnPicker } from "./ChatSuggestionColumnPicker";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ColumnSummary } from "@/clients/datasets/DatasetQueryClient";

type ColumnMeta = Pick<DatasetColumn.T, "name" | "dataType" | "columnIdx">;

function createColumnMeta({
  name,
  dataType,
  columnIdx,
}: {
  name: string;
  dataType: ColumnMeta["dataType"];
  columnIdx: number;
}): ColumnMeta {
  return { name, dataType, columnIdx };
}

function createTextColumnSummary({
  name,
  distinctValuesCount,
}: {
  name: string;
  distinctValuesCount: number;
}): ColumnSummary {
  return {
    name,
    type: "text",
    distinctValuesCount,
    emptyValuesCount: 0,
    percentMissingValues: 0,
    mostCommonValue: { count: 1, value: ["a"] },
  };
}

describe("isIdentifierColumnName", () => {
  const { isIdentifierColumnName } = ChatSuggestionColumnPicker;
  it("matches id, uuid, and uid exactly (case insensitive)", () => {
    expect(isIdentifierColumnName("ID")).toBe(true);
    expect(isIdentifierColumnName("uuid")).toBe(true);
    expect(isIdentifierColumnName("UID")).toBe(true);
  });

  it("does not match compound or suffixed names", () => {
    expect(isIdentifierColumnName("user_id")).toBe(false);
    expect(isIdentifierColumnName("uuid_v2")).toBe(false);
  });
});

describe("isNonGroupableColumnName", () => {
  const { isNonGroupableColumnName } = ChatSuggestionColumnPicker;
  it("treats common identifier and audit columns as non-groupable", () => {
    expect(isNonGroupableColumnName("id")).toBe(true);
    expect(isNonGroupableColumnName("UUID")).toBe(true);
    expect(isNonGroupableColumnName("UID")).toBe(true);
    expect(isNonGroupableColumnName("user_id")).toBe(true);
    expect(isNonGroupableColumnName("created_at")).toBe(true);
  });

  it("allows typical categorical columns", () => {
    expect(isNonGroupableColumnName("category")).toBe(false);
    expect(isNonGroupableColumnName("region")).toBe(false);
    expect(isNonGroupableColumnName("product_name")).toBe(false);
  });
});

describe("pickGroupByColumn", () => {
  const { pickGroupByColumn } = ChatSuggestionColumnPicker;
  it("returns the first text column when no summaries are cached", () => {
    const columns = [
      createColumnMeta({ name: "id", dataType: "bigint", columnIdx: 0 }),
      createColumnMeta({ name: "amount", dataType: "double", columnIdx: 1 }),
      createColumnMeta({ name: "region", dataType: "varchar", columnIdx: 2 }),
      createColumnMeta({ name: "status", dataType: "varchar", columnIdx: 3 }),
    ];
    expect(pickGroupByColumn(columns)).toBe("region");
  });

  it("skips non-groupable text columns for the no-cache fallback", () => {
    const columns = [
      createColumnMeta({ name: "id", dataType: "varchar", columnIdx: 0 }),
      createColumnMeta({ name: "uuid", dataType: "varchar", columnIdx: 1 }),
      createColumnMeta({ name: "UID", dataType: "varchar", columnIdx: 2 }),
      createColumnMeta({ name: "category", dataType: "varchar", columnIdx: 3 }),
    ];
    expect(pickGroupByColumn(columns)).toBe("category");
  });

  it("prefers a cached text column with fewer than 10 distinct values", () => {
    const columns = [
      createColumnMeta({ name: "region", dataType: "varchar", columnIdx: 0 }),
      createColumnMeta({ name: "category", dataType: "varchar", columnIdx: 1 }),
      createColumnMeta({ name: "notes", dataType: "varchar", columnIdx: 2 }),
    ];
    const summaries = new Map<string, ColumnSummary>([
      [
        "region",
        createTextColumnSummary({ name: "region", distinctValuesCount: 50 }),
      ],
      [
        "category",
        createTextColumnSummary({ name: "category", distinctValuesCount: 4 }),
      ],
      [
        "notes",
        createTextColumnSummary({ name: "notes", distinctValuesCount: 200 }),
      ],
    ]);
    expect(pickGroupByColumn(columns, summaries)).toBe("category");
  });

  it("picks the text column with the fewest known distinct values when none are enum-like", () => {
    const columns = [
      createColumnMeta({ name: "region", dataType: "varchar", columnIdx: 0 }),
      createColumnMeta({ name: "category", dataType: "varchar", columnIdx: 1 }),
    ];
    const summaries = new Map<string, ColumnSummary>([
      [
        "region",
        createTextColumnSummary({ name: "region", distinctValuesCount: 50 }),
      ],
      [
        "category",
        createTextColumnSummary({ name: "category", distinctValuesCount: 12 }),
      ],
    ]);
    expect(pickGroupByColumn(columns, summaries)).toBe("category");
  });

  it("returns undefined when there are no text columns", () => {
    expect(
      pickGroupByColumn([
        createColumnMeta({ name: "amount", dataType: "double", columnIdx: 0 }),
      ]),
    ).toBeUndefined();
  });

  it("excludes already-used group-by columns when picking a second dimension", () => {
    const columns = [
      createColumnMeta({ name: "region", dataType: "varchar", columnIdx: 0 }),
      createColumnMeta({ name: "category", dataType: "varchar", columnIdx: 1 }),
      createColumnMeta({ name: "status", dataType: "varchar", columnIdx: 2 }),
    ];
    expect(
      pickGroupByColumn(columns, undefined, {
        excludeColumnNames: ["region"],
      }),
    ).toBe("category");
  });
});

describe("isNonAverageableColumnName", () => {
  const { isNonAverageableColumnName } = ChatSuggestionColumnPicker;
  it("treats phone, SSN, and postal columns as non-averageable", () => {
    expect(isNonAverageableColumnName("phone_number")).toBe(true);
    expect(isNonAverageableColumnName("SSN")).toBe(true);
    expect(isNonAverageableColumnName("zip_code")).toBe(true);
    expect(isNonAverageableColumnName("customer_mobile")).toBe(true);
  });

  it("allows typical measure columns", () => {
    expect(isNonAverageableColumnName("amount")).toBe(false);
    expect(isNonAverageableColumnName("revenue")).toBe(false);
    expect(isNonAverageableColumnName("quantity")).toBe(false);
  });
});

describe("pickAverageColumn", () => {
  const { pickAverageColumn } = ChatSuggestionColumnPicker;
  it("returns the first numeric column by column index", () => {
    const columns = [
      createColumnMeta({ name: "name", dataType: "varchar", columnIdx: 0 }),
      createColumnMeta({ name: "amount", dataType: "double", columnIdx: 1 }),
      createColumnMeta({ name: "count", dataType: "bigint", columnIdx: 2 }),
    ];
    expect(pickAverageColumn(columns)).toBe("amount");
  });

  it("returns undefined when there are no numeric columns", () => {
    expect(
      pickAverageColumn([
        createColumnMeta({ name: "name", dataType: "varchar", columnIdx: 0 }),
      ]),
    ).toBeUndefined();
  });

  it("skips identifier columns even when stored as numeric types", () => {
    const columns = [
      createColumnMeta({ name: "ID", dataType: "bigint", columnIdx: 0 }),
      createColumnMeta({ name: "UUID", dataType: "double", columnIdx: 1 }),
      createColumnMeta({ name: "UID", dataType: "bigint", columnIdx: 2 }),
      createColumnMeta({ name: "amount", dataType: "double", columnIdx: 3 }),
    ];
    expect(pickAverageColumn(columns)).toBe("amount");
  });

  it("skips phone and SSN columns stored as numeric types", () => {
    const columns = [
      createColumnMeta({ name: "phone", dataType: "bigint", columnIdx: 0 }),
      createColumnMeta({ name: "ssn", dataType: "double", columnIdx: 1 }),
      createColumnMeta({ name: "zip", dataType: "bigint", columnIdx: 2 }),
      createColumnMeta({
        name: "total_amount",
        dataType: "double",
        columnIdx: 3,
      }),
    ];
    expect(pickAverageColumn(columns)).toBe("total_amount");
  });

  it("returns undefined when every numeric column is non-averageable", () => {
    const columns = [
      createColumnMeta({ name: "id", dataType: "bigint", columnIdx: 0 }),
      createColumnMeta({
        name: "phone_number",
        dataType: "double",
        columnIdx: 1,
      }),
      createColumnMeta({ name: "zip_code", dataType: "bigint", columnIdx: 2 }),
    ];
    expect(pickAverageColumn(columns)).toBeUndefined();
  });
});

describe("coordinates and codes", () => {
  it("treats latitude, longitude, FIPS, and numbered code columns as non-averageable", () => {
    expect(
      ["Lat", "Long_", "lng", "FIPS", "code3"].map(
        ChatSuggestionColumnPicker.isNonAverageableColumnName,
      ),
    ).toEqual([true, true, true, true, true]);
  });
});

describe("pickMeasureColumn", () => {
  it("returns the last numeric column that is not an id, code, or coordinate", () => {
    const columns = [
      createColumnMeta({
        name: "Province_State",
        dataType: "varchar",
        columnIdx: 0,
      }),
      createColumnMeta({ name: "UID", dataType: "bigint", columnIdx: 1 }),
      createColumnMeta({ name: "code3", dataType: "bigint", columnIdx: 2 }),
      createColumnMeta({ name: "FIPS", dataType: "double", columnIdx: 3 }),
      createColumnMeta({ name: "Lat", dataType: "double", columnIdx: 4 }),
      createColumnMeta({ name: "Long_", dataType: "double", columnIdx: 5 }),
      createColumnMeta({
        name: "Population",
        dataType: "bigint",
        columnIdx: 6,
      }),
      createColumnMeta({ name: "date", dataType: "date", columnIdx: 7 }),
      createColumnMeta({
        name: "daily_new_deaths",
        dataType: "bigint",
        columnIdx: 8,
      }),
    ];
    expect(ChatSuggestionColumnPicker.pickMeasureColumn(columns)).toBe(
      "daily_new_deaths",
    );
    expect(ChatSuggestionColumnPicker.pickDateColumn(columns)).toBe("date");
  });

  it("returns undefined when every numeric column is a coordinate", () => {
    expect(
      ChatSuggestionColumnPicker.pickMeasureColumn([
        createColumnMeta({ name: "Lat", dataType: "double", columnIdx: 0 }),
        createColumnMeta({ name: "Long", dataType: "double", columnIdx: 1 }),
      ]),
    ).toBeUndefined();
  });
});
