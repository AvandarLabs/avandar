import { describe, expect, it } from "vitest";
import { makeColumnDescriptionText } from "@/lib/agent/dataAgent/createDataAgentTools/createDescribeColumnsTool/makeColumnDescriptionText/makeColumnDescriptionText";
import type { ColumnDetail } from "@/lib/agent/dataAgent/columnDetails/ColumnDetails";
import type { ColumnDescription } from "@/lib/agent/dataAgent/createDataAgentTools/createDescribeColumnsTool/makeColumnDescriptionText/makeColumnDescriptionText";

function _column(overrides: Partial<ColumnDetail> = {}): ColumnDetail {
  return {
    name: "Estado",
    filledCount: 100,
    distinctCount: 8,
    isDistinctExact: true,
    ...overrides,
  };
}

function _describe({
  column,
  overrides = {},
}: {
  column: ColumnDetail;
  overrides?: Partial<ColumnDescription>;
}): string {
  return makeColumnDescriptionText({
    alias: "t0",
    details: { rowCount: 100, columns: [column] },
    asksForLabels: false,
    sharedLists: [],
    droppedColumnNames: [],
    ...overrides,
  });
}

describe("makeColumnDescriptionText", () => {
  it("starts with the row count and gives each column a line", () => {
    expect(
      makeColumnDescriptionText({
        alias: "t0",
        details: {
          rowCount: 90,
          columns: [
            _column({ filledCount: 88 }),
            _column({ name: "Zona", filledCount: 90, distinctCount: 1 }),
          ],
        },
        asksForLabels: false,
        sharedLists: [],
        droppedColumnNames: [],
      }),
    ).toBe(
      [
        "t0 has 90 rows.",
        "- Estado: 2% empty, 8 different values.",
        "- Zona: 0% empty, 1 different value.",
      ].join("\n"),
    );
  });

  it("says when a dataset has no rows", () => {
    expect(
      _describe({
        column: _column(),
        overrides: { details: { rowCount: 0, columns: [_column()] } },
      }),
    ).toBe("t0 has no rows.");
  });

  it.each([
    [999, "under 1% empty"],
    [1, "over 99% empty"],
  ])(
    "does not round %i filled cells of 1000 to all or none",
    (filledCount, text) => {
      expect(
        _describe({
          column: _column(),
          overrides: {
            details: { rowCount: 1000, columns: [_column({ filledCount })] },
          },
        }),
      ).toContain(text);
    },
  );

  it("says a column is completely empty, and nothing else about it", () => {
    expect(
      _describe({
        column: _column({ filledCount: 0, distinctCount: 0 }),
        overrides: {
          asksForLabels: true,
        },
      }),
    ).toBe("t0 has 100 rows.\n- Estado: completely empty.");
  });

  it("says about for a count that is not exact", () => {
    expect(
      _describe({ column: _column({ isDistinctExact: false }) }),
    ).toContain("about 8 different values");
  });

  it("gives the conversion for Excel dates", () => {
    expect(
      _describe({
        column: _column({
          name: 'Fecha "alta"',
          format: { kind: "excel_serial_date" },
        }),
      }),
    ).toContain(
      `Dates stored as Excel serial numbers. Read them with DATE '1899-12-30' + CAST(floor(TRY_CAST("Fecha ""alta""" AS DOUBLE)) AS INTEGER).`,
    );
  });

  it("asks the model to state the order of dates that read both ways", () => {
    const format = { kind: "text_date", format: "%m/%d/%Y" } as const;

    expect(
      _describe({
        column: _column({ format: { ...format, isDayMonthAmbiguous: true } }),
      }),
    ).toContain("Say in summary which order you used.");
    expect(
      _describe({
        column: _column({ format: { ...format, isDayMonthAmbiguous: false } }),
      }),
    ).toContain(
      `Dates stored as text. Read them with try_strptime("Estado", '%m/%d/%Y').`,
    );
  });

  it("gives the conversion for numbers stored as text", () => {
    expect(
      _describe({ column: _column({ format: { kind: "text_number" } }) }),
    ).toContain(
      `Numbers stored as text. Read them with TRY_CAST("Estado" AS DOUBLE).`,
    );
  });

  it("writes shared labels as JSON strings, so quotes and spaces stay exact", () => {
    expect(
      _describe({
        column: _column(),
        overrides: {
          asksForLabels: true,
          sharedLists: [
            { columnName: "Estado", labels: ['Cerrada "ok"', "En revisión "] },
          ],
        },
      }),
    ).toContain(`Labels: "Cerrada \\"ok\\"", "En revisión ".`);
  });

  it("never writes the raw labels a detail still holds", () => {
    expect(
      _describe({
        column: _column({ labels: ["Rosa Quispe"] }),
        overrides: { asksForLabels: true },
      }),
    ).toBe(
      "t0 has 100 rows.\n- Estado: 0% empty, 8 different values. Labels not available.",
    );
  });

  it("tells the model to ask on its own for a list left out to fit", () => {
    expect(
      _describe({
        column: _column(),
        overrides: {
          asksForLabels: true,
          droppedColumnNames: ["Estado"],
        },
      }),
    ).toContain("Ask for this column on its own.");
  });
});
