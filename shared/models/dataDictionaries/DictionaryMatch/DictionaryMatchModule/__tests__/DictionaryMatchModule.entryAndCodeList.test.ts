import { describe, expect, it } from "vitest";
import { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile.ts";
import { DictionaryMatch } from "$/models/dataDictionaries/DictionaryMatch/DictionaryMatch.ts";
import {
  CDC,
  GENDER,
  makeEntry,
  makeProfile,
  NYS,
  SEX_129,
  SEX_MFU,
} from "$/models/dataDictionaries/DictionaryMatch/DictionaryMatchModule/__tests__/DictionaryMatchModule.fixtures.ts";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList.ts";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry.ts";
import type { DataDictionaryEntryCoding } from "$/models/dataDictionaries/DataDictionaryEntryCoding/DataDictionaryEntryCoding.ts";
import { prop } from "@avandar/utils";

describe("DictionaryMatch.getEntryMatch", () => {
  it("picks the code list that covers the column's values", () => {
    const match = DictionaryMatch.getEntryMatch(
      GENDER,
      makeEntry({
        entryId: "entry-sex" as DataDictionaryEntry.Id,
        entryName: "sex",
        columnNames: ["GENDER"],
        codeLists: [SEX_MFU, SEX_129],
      }),
    );

    expect(match).toMatchObject({
      codeListId: SEX_129.id,
      coverage: 1,
      direction: "decode",
      fit: "fits",
    });
  });

  it("reads a column of labels as labels", () => {
    const match = DictionaryMatch.getEntryMatch(
      makeProfile(
        "sex",
        [
          ["Male", 10],
          ["female", 8],
        ],
        "varchar",
      ),
      makeEntry({
        entryId: "entry-sex" as DataDictionaryEntry.Id,
        entryName: "sex",
        codeLists: [SEX_129],
      }),
    );

    expect(match?.direction).toBe("encode");
    expect(match?.coverage).toBe(1);
  });

  it("says the values do not fit when the names match but the codes do not", () => {
    const match = DictionaryMatch.getEntryMatch(
      GENDER,
      makeEntry({
        entryId: "entry-sex" as DataDictionaryEntry.Id,
        entryName: "sex",
        columnNames: ["GENDER"],
        codeLists: [SEX_MFU],
      }),
    );

    expect(match?.fit).toBe("values_dont_fit");
    expect(match?.coverage).toBe(0);
  });

  it("matches an entry with no codes as a description", () => {
    const match = DictionaryMatch.getEntryMatch(
      makeProfile("CaseNo", undefined, "varchar"),
      makeEntry({
        entryId: "entry-case" as DataDictionaryEntry.Id,
        entryName: "case_id",
        columnNames: ["CaseNo"],
        kind: "identifier",
      }),
    );

    expect(match?.fit).toBe("description");
  });

  it("matches a leading-zero code to the code it stands for", () => {
    const match = DictionaryMatch.getEntryMatch(
      makeProfile("GENDER", [
        ["01", 5],
        ["02", 4],
      ]),
      makeEntry({
        entryId: "entry-sex" as DataDictionaryEntry.Id,
        entryName: "sex",
        columnNames: ["GENDER"],
        codeLists: [SEX_129],
      }),
    );

    expect(match?.coverage).toBe(1);
    expect(match?.fit).toBe("fits");
  });

  it.each([
    ["has too many values to list", undefined],
    ["holds only nulls", []],
  ] as const)(
    "keeps the primary list for a column that %s, ranked below any comparison",
    (_label, values) => {
      const match = DictionaryMatch.getEntryMatch(
        makeProfile("GENDER", values),
        makeEntry({
          entryId: "entry-sex" as DataDictionaryEntry.Id,
          entryName: "sex",
          columnNames: ["GENDER"],
          codeLists: [SEX_MFU, SEX_129],
        }),
      );

      expect(match).toMatchObject({
        fit: "not_compared",
        codeListId: SEX_MFU.id,
        codeListName: SEX_MFU.name,
        coverage: undefined,
        direction: "decode",
      });
      expect(match?.score).toBeLessThanOrEqual(ColumnProfile.SUGGESTION_SCORE);
    },
  );

  it("ignores an entry whose name and values share nothing with the column", () => {
    expect(
      DictionaryMatch.getEntryMatch(
        GENDER,
        makeEntry({
          entryId: "entry-zip" as DataDictionaryEntry.Id,
          entryName: "zip_code",
          kind: "text",
        }),
      ),
    ).toBeUndefined();
  });
});

describe("DictionaryMatch.toMatchEntries", () => {
  const ENTRY = {
    id: "entry-sex" as DataDictionaryEntry.Id,
    dictionaryId: CDC,
    name: "sex",
    columnNames: ["GENDER"],
    kind: "categorical",
    position: 2,
  } as DataDictionaryEntry.T;
  const LISTS = [SEX_MFU, SEX_129].map((list) => {
    return { ...list, isOrdered: false } as DataDictionaryCodeList.T;
  });

  function _coding({
    codeListId,
    isPrimary,
  }: {
    codeListId: string;
    isPrimary: boolean;
  }): DataDictionaryEntryCoding.T {
    return {
      entryId: ENTRY.id,
      codeListId,
      isPrimary,
    } as DataDictionaryEntryCoding.T;
  }

  it("ranks by the dictionary list, puts the primary list first, and skips missing lists", () => {
    const [entry, ...rest] = DictionaryMatch.toMatchEntries({
      dictionaries: [{ id: NYS }, { id: CDC }],
      entries: [ENTRY],
      codeLists: LISTS,
      codings: [
        _coding({ codeListId: SEX_MFU.id, isPrimary: false }),
        _coding({ codeListId: "list-gone", isPrimary: false }),
        _coding({ codeListId: SEX_129.id, isPrimary: true }),
      ],
    });

    expect(rest).toEqual([]);
    expect(entry).toMatchObject({ dictionaryRank: 1, position: 2 });
    expect(
      entry?.codeLists.map(prop("id")),
    ).toEqual([SEX_129.id, SEX_MFU.id]);
  });

  it("drops entries of dictionaries that are not in the list", () => {
    expect(
      DictionaryMatch.toMatchEntries({
        dictionaries: [{ id: NYS }],
        entries: [ENTRY],
        codeLists: LISTS,
        codings: [],
      }),
    ).toEqual([]);
  });
});

describe("DictionaryMatch.getBestCodeList", () => {
  const ENTRY_SEX = makeEntry({
    entryId: "entry-sex" as DataDictionaryEntry.Id,
    entryName: "sex",
    codeLists: [SEX_129, SEX_MFU],
  });

  it("picks the list covering the most rows, whatever the column is named", () => {
    const profile = makeProfile(
      "q7",
      [
        ["M", 10],
        ["F", 8],
      ],
      "varchar",
    );

    expect(DictionaryMatch.getBestCodeList(profile, ENTRY_SEX)).toEqual({
      codeListId: SEX_MFU.id,
      direction: "decode",
      coverage: 1,
    });
  });

  it("falls back to the primary list holding codes when values were not compared", () => {
    expect(
      DictionaryMatch.getBestCodeList(makeProfile("sex", undefined), ENTRY_SEX),
    ).toEqual({
      codeListId: SEX_129.id,
      direction: "decode",
      coverage: undefined,
    });
  });

  it("is undefined for an entry with no code list", () => {
    expect(
      DictionaryMatch.getBestCodeList(
        GENDER,
        makeEntry({
          entryId: "entry-age" as DataDictionaryEntry.Id,
          entryName: "age",
        }),
      ),
    ).toBeUndefined();
  });
});
