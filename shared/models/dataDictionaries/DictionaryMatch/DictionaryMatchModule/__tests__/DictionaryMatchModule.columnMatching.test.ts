import { describe, expect, it } from "vitest";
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
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry.ts";

describe("DictionaryMatch.findColumnMatches", () => {
  const nysSex = makeEntry({
    entryId: "entry-nys-sex" as DataDictionaryEntry.Id,
    entryName: "sex",
    columnNames: ["GENDER"],
    codeLists: [SEX_MFU],
  });
  const cdcSex = makeEntry({
    dictionaryId: CDC,
    dictionaryRank: 1,
    entryId: "entry-cdc-sex" as DataDictionaryEntry.Id,
    entryName: "sex",
    columnNames: ["GENDER"],
    codeLists: [SEX_129],
  });

  it("puts the match whose codes fit first", () => {
    const matches = DictionaryMatch.findColumnMatches(
      [GENDER],
      [nysSex, cdcSex],
    ).get("GENDER");

    expect(
      matches?.map((match) => {
        return match.dictionaryId;
      }),
    ).toEqual([CDC, NYS]);
  });

  it("orders matches the same whatever order the entries arrive in", () => {
    const forward = DictionaryMatch.findColumnMatches(
      [GENDER],
      [nysSex, cdcSex],
    );
    const backward = DictionaryMatch.findColumnMatches(
      [GENDER],
      [cdcSex, nysSex],
    );

    expect(backward).toEqual(forward);
  });

  it("orders tied matches the same whatever order they arrive in", () => {
    const tied = [
      { ...cdcSex, entryId: "entry-c" as DataDictionaryEntry.Id },
      { ...nysSex, position: 1, entryId: "entry-b" as DataDictionaryEntry.Id },
      { ...nysSex, entryId: "entry-z" as DataDictionaryEntry.Id },
      { ...nysSex, entryId: "entry-a" as DataDictionaryEntry.Id },
    ].map((entry) => {
      return { ...entry, codeLists: [SEX_129] };
    });

    const forward = DictionaryMatch.findColumnMatches([GENDER], tied);
    const backward = DictionaryMatch.findColumnMatches(
      [GENDER],
      [...tied].reverse(),
    );

    expect(backward).toEqual(forward);
    expect(
      forward.get("GENDER")?.map((match) => {
        return match.entryId;
      }),
    ).toEqual(["entry-a", "entry-z", "entry-b", "entry-c"]);
  });

  it("breaks a tie by the dictionary's place in the list", () => {
    const sameInCdc = { ...cdcSex, codeLists: [SEX_129] };
    const sameInNys = { ...nysSex, codeLists: [SEX_129] };

    const matches = DictionaryMatch.findColumnMatches(
      [GENDER],
      [sameInCdc, sameInNys],
    ).get("GENDER");

    expect(matches?.[0]?.dictionaryId).toBe(NYS);
  });
});

describe("DictionaryMatch.pickDefaultMatch", () => {
  it("never starts a column on a list whose values do not fit", () => {
    const match = DictionaryMatch.getEntryMatch(
      GENDER,
      makeEntry({
        entryId: "entry-sex" as DataDictionaryEntry.Id,
        entryName: "sex",
        columnNames: ["GENDER"],
        codeLists: [SEX_MFU],
      }),
    );

    expect(
      DictionaryMatch.pickDefaultMatch(match ? [match] : []),
    ).toBeUndefined();
  });

  it("falls back to a description when no list fits", () => {
    const description = DictionaryMatch.getEntryMatch(
      makeProfile("CaseNo", undefined, "varchar"),
      makeEntry({
        entryId: "entry-case" as DataDictionaryEntry.Id,
        entryName: "case_id",
        columnNames: ["CaseNo"],
        kind: "identifier",
      }),
    );

    expect(
      DictionaryMatch.pickDefaultMatch(description ? [description] : [])?.fit,
    ).toBe("description");
  });

  it("prefers the list covering more rows over a higher score", () => {
    const base: DictionaryMatch.T = {
      dictionaryId: NYS,
      dictionaryRank: 0,
      entryId: "entry-a" as DataDictionaryEntry.Id,
      entryName: "sex",
      position: 0,
      codeListId: SEX_129.id,
      codeListName: SEX_129.name,
      coverage: 0.6,
      direction: "decode",
      fit: "fits",
      score: 0.95,
    };
    const wider = {
      ...base,
      entryId: "entry-b" as DataDictionaryEntry.Id,
      coverage: 1,
      score: 0.8,
    };

    expect(DictionaryMatch.pickDefaultMatch([base, wider])?.entryId).toBe(
      "entry-b",
    );
  });

  it("picks the best description whatever order the matches arrive in", () => {
    const weaker: DictionaryMatch.T = {
      dictionaryId: NYS,
      dictionaryRank: 0,
      entryId: "entry-weak" as DataDictionaryEntry.Id,
      entryName: "case",
      position: 0,
      codeListId: undefined,
      codeListName: undefined,
      coverage: undefined,
      direction: "decode",
      fit: "description",
      score: 0.7,
    };
    const stronger = {
      ...weaker,
      entryId: "entry-strong" as DataDictionaryEntry.Id,
      score: 0.9,
    };

    expect(DictionaryMatch.pickDefaultMatch([weaker, stronger])?.entryId).toBe(
      "entry-strong",
    );
  });
});
