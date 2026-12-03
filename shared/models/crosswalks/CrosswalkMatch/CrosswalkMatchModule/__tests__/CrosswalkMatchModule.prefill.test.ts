import { describe, expect, it } from "vitest";
import { CrosswalkMatch } from "$/models/crosswalks/CrosswalkMatch/CrosswalkMatch.ts";
import {
  CASE,
  COUNTY,
  ENTRY_SEX,
  KINGS_ZIP,
  makeColumnProfile,
  ONSET,
  SEX,
  SEX_129,
  SEX_MFU,
  SOURCES,
  TARGETS,
  ZIP,
} from "$/models/crosswalks/CrosswalkMatch/CrosswalkMatchModule/__tests__/CrosswalkMatchModule.fixtures.ts";

describe("CrosswalkMatch.chooseCodeList", () => {
  it("picks M/F/U over 1/2/9 for a column holding M and F", () => {
    expect(
      CrosswalkMatch.chooseCodeList({
        profile: makeColumnProfile("sex", "varchar", [
          ["M", 40],
          ["F", 38],
        ]),
        entry: ENTRY_SEX,
      }),
    ).toEqual({ codeListId: SEX_MFU.id, holdsLabels: false, coverage: 1 });
  });

  it("says the column holds labels when it holds Male and Female", () => {
    expect(
      CrosswalkMatch.chooseCodeList({
        profile: makeColumnProfile("sex", "varchar", [
          ["Male", 40],
          ["Female", 38],
        ]),
        entry: ENTRY_SEX,
      }),
    ).toEqual({ codeListId: SEX_129.id, holdsLabels: true, coverage: 1 });
  });

  it("falls back to the primary list holding codes when values were not read", () => {
    expect(
      CrosswalkMatch.chooseCodeList({
        profile: makeColumnProfile("sex", "varchar"),
        entry: ENTRY_SEX,
      }),
    ).toEqual({
      codeListId: SEX_129.id,
      holdsLabels: false,
      coverage: undefined,
    });
  });

  it("is undefined for an entry with no code list", () => {
    expect(
      CrosswalkMatch.chooseCodeList({
        profile: makeColumnProfile("sex", "varchar"),
        entry: { ...ENTRY_SEX, codeLists: [] },
      }),
    ).toBeUndefined();
  });
});

describe("CrosswalkMatch.suggestConvert", () => {
  const ZIP_TARGET = TARGETS[3]!.profile;

  it("pads a ZIP stored as a whole number to the reference's five digits", () => {
    expect(
      CrosswalkMatch.suggestConvert({
        source: KINGS_ZIP,
        target: ZIP_TARGET,
        targetDataType: "varchar",
        dateFormat: undefined,
      }),
    ).toEqual({ kind: "pad_text", length: 5 });
  });

  it("pads nothing when every source value already has the length", () => {
    expect(
      CrosswalkMatch.suggestConvert({
        source: makeColumnProfile("zip", "varchar", [["10451", 3]]),
        target: ZIP_TARGET,
        targetDataType: "varchar",
        dateFormat: undefined,
      }),
    ).toBeUndefined();
  });

  it("pads nothing when the reference's values have different lengths", () => {
    expect(
      CrosswalkMatch.suggestConvert({
        source: KINGS_ZIP,
        target: makeColumnProfile("zip", "varchar", [
          ["00501", 3],
          ["1045", 7],
        ]),
        targetDataType: "varchar",
        dateFormat: undefined,
      }),
    ).toBeUndefined();
  });

  it("reads a text column in a detected format as a date", () => {
    expect(
      CrosswalkMatch.suggestConvert({
        source: makeColumnProfile("onset_dt", "varchar"),
        target: makeColumnProfile("rash_onset_date", "date"),
        targetDataType: "date",
        dateFormat: "%m/%d/%Y",
      }),
    ).toEqual({ kind: "parse_date", format: "%m/%d/%Y" });
  });

  it("reads nothing as a date when no format was detected", () => {
    expect(
      CrosswalkMatch.suggestConvert({
        source: makeColumnProfile("onset_dt", "varchar"),
        target: makeColumnProfile("rash_onset_date", "date"),
        targetDataType: "date",
        dateFormat: undefined,
      }),
    ).toBeUndefined();
  });
});

describe("CrosswalkMatch.prefillLayout", () => {
  const COLUMNS = [
    { id: CASE, entryId: undefined, dataType: "varchar" as const },
    { id: SEX, entryId: ENTRY_SEX.entryId, dataType: "varchar" as const },
    { id: ONSET, entryId: undefined, dataType: "date" as const },
    { id: ZIP, entryId: undefined, dataType: "varchar" as const },
    { id: COUNTY, entryId: undefined, dataType: "varchar" as const },
  ];
  const ENTRIES = new Map([[ENTRY_SEX.entryId as string, ENTRY_SEX]]);
  const COUNTY_TARGET = {
    columnId: COUNTY,
    profile: makeColumnProfile("county", "varchar"),
  };

  it("carries over first, then fills the rest from the scorer, in column order", () => {
    const prefills = CrosswalkMatch.prefillLayout({
      columns: COLUMNS,
      targets: [...TARGETS, COUNTY_TARGET],
      sources: SOURCES,
      carriedOver: [
        { columnId: COUNTY, fill: { kind: "constant", value: "Bronx" } },
      ],
      entriesById: ENTRIES,
      dateFormatsBySourceColumn: new Map([["onset_dt", "%m/%d/%Y"]]),
    });

    expect(prefills).toEqual([
      {
        columnId: CASE,
        fill: {
          kind: "column",
          sourceColumn: "CaseNo",
          convert: undefined,
          codeListId: undefined,
          holdsLabels: false,
        },
        status: "suggested",
        confidence: expect.closeTo(0.6538, 4),
        reason: "name_and_type",
      },
      {
        columnId: SEX,
        fill: {
          kind: "column",
          sourceColumn: "pt_sex_cd",
          convert: undefined,
          codeListId: SEX_129.id,
          holdsLabels: false,
        },
        status: "suggested",
        confidence: 0.775,
        reason: "same_values",
      },
      {
        columnId: ONSET,
        fill: {
          kind: "column",
          sourceColumn: "onset_dt",
          convert: { kind: "parse_date", format: "%m/%d/%Y" },
          codeListId: undefined,
          holdsLabels: false,
        },
        status: "suggested",
        confidence: expect.closeTo(0.7077, 4),
        reason: "name_and_type",
      },
      {
        columnId: ZIP,
        fill: {
          kind: "column",
          sourceColumn: "zip",
          convert: { kind: "pad_text", length: 5 },
          codeListId: undefined,
          holdsLabels: false,
        },
        status: "confirmed",
        confidence: 0.9,
        reason: "name_and_type",
      },
      {
        columnId: COUNTY,
        fill: { kind: "constant", value: "Bronx" },
        status: "suggested",
        confidence: undefined,
        reason: "similar_layout",
      },
    ]);
  });

  it("never fills a second column from a source a carried fill uses", () => {
    const prefills = CrosswalkMatch.prefillLayout({
      columns: COLUMNS,
      targets: TARGETS,
      sources: SOURCES,
      carriedOver: [
        {
          columnId: ZIP,
          fill: {
            kind: "column",
            sourceColumn: "caseno",
            convert: undefined,
            codeListId: undefined,
            holdsLabels: false,
          },
        },
      ],
      entriesById: ENTRIES,
    });

    expect(
      prefills.map((prefill) => {
        return prefill.columnId;
      }),
    ).toEqual([SEX, ONSET, ZIP]);
  });

  it("ignores a carried fill for a column the crosswalk no longer has", () => {
    const prefills = CrosswalkMatch.prefillLayout({
      columns: COLUMNS.slice(0, 1),
      targets: TARGETS.slice(0, 1),
      sources: SOURCES,
      carriedOver: [
        { columnId: COUNTY, fill: { kind: "constant", value: "Bronx" } },
      ],
      entriesById: ENTRIES,
    });

    expect(
      prefills.map((prefill) => {
        return prefill.columnId;
      }),
    ).toEqual([CASE]);
  });
});
