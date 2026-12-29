import { describe, expect, it } from "vitest";
import { ColumnCodes } from "$/models/dataDictionaries/ColumnCodes/ColumnCodes.ts";
import {
  ROWS,
  SEX_PAIRS,
} from "$/models/dataDictionaries/ColumnCodes/ColumnCodesModule/__tests__/ColumnCodesModule.fixtures.ts";

describe("ColumnCodes.fromRows", () => {
  it("joins a binding to its dictionary, entry, and code list", () => {
    const codes = ColumnCodes.fromRows(ROWS).get("col-gender");

    expect(codes).toMatchObject({
      dictionaryName: "NYS measles case report",
      entryName: "sex",
      codeListName: "Sex (1/2/9)",
      description: "Sex on the report.",
      pairs: SEX_PAIRS,
    });
  });

  it("keeps a description-only binding with no pairs", () => {
    const codes = ColumnCodes.fromRows(ROWS).get("col-case");

    expect(codes?.pairs).toEqual([]);
    expect(codes?.codeListName).toBeUndefined();
  });

  it("leaves out a binding whose entry is gone", () => {
    expect(ColumnCodes.fromRows(ROWS).has("col-orphan")).toBe(false);
  });

  it("gives a reference binding its versions and no pin", () => {
    expect(ColumnCodes.fromRows(ROWS).get("col-gender")).toMatchObject({
      isPinned: false,
      isSourceDeleted: false,
      keepsOriginal: false,
      appliedDictionaryVersion: 2,
      currentDictionaryVersion: 3,
      direction: "decode",
    });
  });

  it("describes a decoded column by the labels it now holds", () => {
    const rows: ColumnCodes.Rows = {
      ...ROWS,
      bindings: [
        { ...ROWS.bindings[0]!, mode: "convert", direction: "decode" },
      ],
    };

    expect(ColumnCodes.fromRows(rows).get("col-gender")?.direction).toBe(
      "encode",
    );
  });

  it("describes an encoded column by the codes it now holds", () => {
    const rows: ColumnCodes.Rows = {
      ...ROWS,
      bindings: [
        { ...ROWS.bindings[0]!, mode: "convert", direction: "encode" },
      ],
    };

    expect(ColumnCodes.fromRows(rows).get("col-gender")?.direction).toBe(
      "decode",
    );
  });

  it("shows a pinned binding's pairs and order, not the live list's", () => {
    const pinnedPairs = [SEX_PAIRS[0]!];
    const rows: ColumnCodes.Rows = {
      ...ROWS,
      bindings: [
        {
          ...ROWS.bindings[0]!,
          mode: "convert",
          pinnedPairs,
          pinnedIsOrdered: true,
        },
      ],
    };

    expect(ColumnCodes.fromRows(rows).get("col-gender")).toMatchObject({
      pairs: pinnedPairs,
      isOrdered: true,
      isPinned: true,
    });
  });

  it("keeps a pinned binding whose dictionary was deleted, with blank names", () => {
    const rows: ColumnCodes.Rows = {
      ...ROWS,
      bindings: [
        {
          ...ROWS.bindings[2]!,
          mode: "convert",
          pinnedPairs: SEX_PAIRS,
          pinnedIsOrdered: false,
        },
      ],
    };

    expect(ColumnCodes.fromRows(rows).get("col-orphan")).toMatchObject({
      dictionaryId: "",
      dictionaryName: "",
      entryName: "",
      pairs: SEX_PAIRS,
      isSourceDeleted: true,
      currentDictionaryVersion: undefined,
      direction: "encode",
    });
  });
});

describe("ColumnCodes.fromStoredPairs", () => {
  it("reads stored snake_case pairs", () => {
    expect(
      ColumnCodes.fromStoredPairs([
        {
          code: "1",
          label: "Male",
          accepted_spellings: ["M"],
          is_missing: false,
        },
      ]),
    ).toEqual([
      { code: "1", label: "Male", acceptedSpellings: ["M"], isMissing: false },
    ]);
  });

  it("skips a pair without a code", () => {
    expect(ColumnCodes.fromStoredPairs([{ label: "Male" }, "junk"])).toEqual(
      [],
    );
  });
});

describe("ColumnCodes.findPairByLabel", () => {
  it("finds a pair by its label, ignoring case", () => {
    expect(
      ColumnCodes.findPairByLabel(
        { direction: "decode", pairs: SEX_PAIRS },
        "female",
      )?.code,
    ).toBe("2");
  });

  it("finds a pair by an accepted spelling", () => {
    expect(
      ColumnCodes.findPairByLabel(
        { direction: "decode", pairs: SEX_PAIRS },
        "m",
      )?.code,
    ).toBe("1");
  });

  it("does not match a pair whose label is blank", () => {
    expect(
      ColumnCodes.findPairByLabel(
        {
          direction: "decode",
          pairs: [{ ...SEX_PAIRS[0]!, label: "  ", acceptedSpellings: [] }],
        },
        "male",
      ),
    ).toBeUndefined();
  });

  it("finds nothing for a blank query", () => {
    expect(
      ColumnCodes.findPairByLabel(
        { direction: "decode", pairs: SEX_PAIRS },
        "  ",
      ),
    ).toBeUndefined();
  });
});

describe("ColumnCodes.getRowIdsFromBindings", () => {
  it("lists each named id once and skips the ones a binding lacks", () => {
    const binding = ROWS.bindings[0]!;
    const ids = ColumnCodes.getRowIdsFromBindings([
      binding,
      { ...binding, datasetColumnId: "col-other" },
      {
        ...binding,
        datasetColumnId: "col-orphan",
        dictionaryId: "dict-2",
        entryId: undefined,
        codeListId: undefined,
      },
    ]);

    expect(ids).toEqual({
      dictionaryIds: ["dict-1", "dict-2"],
      entryIds: ["entry-sex"],
      codeListIds: ["list-sex"],
    });
  });
});
