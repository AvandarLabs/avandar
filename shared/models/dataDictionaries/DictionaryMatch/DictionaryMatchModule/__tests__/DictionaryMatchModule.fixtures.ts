import type { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile.ts";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary.ts";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList.ts";
import type { DictionaryMatch } from "$/models/dataDictionaries/DictionaryMatch/DictionaryMatch.ts";
import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";

/** Sample NYS dictionary id for match tests. */
export const NYS = "dict-nys" as DataDictionary.Id;

/** Sample CDC dictionary id for match tests. */
export const CDC = "dict-cdc" as DataDictionary.Id;

/** Builds a column profile from compact value/count tuples. */
export function makeProfile(
  columnName: string,
  values: ReadonlyArray<readonly [string, number]> | undefined,
  dataType: ColumnProfile.T["dataType"] = "bigint",
): ColumnProfile.T {
  const listed = values?.map(([value, rowCount]) => {
    return { value, rowCount };
  });
  const rowCount = (listed ?? []).reduce((sum, item) => {
    return sum + item.rowCount;
  }, 0);
  return {
    datasetId: "dataset-1" as Dataset.Id,
    datasetName: "Bronx line list",
    columnName,
    dataType,
    rowCount,
    nonNullCount: rowCount,
    distinctCount: listed?.length ?? 1000,
    values: listed,
    dateShare: undefined,
    numberRange: undefined,
  };
}

/** Builds code pairs from compact [code, label] tuples. */
export function makePairs(
  pairs: ReadonlyArray<readonly [string, string]>,
): DataDictionaryCodeList.Pair[] {
  return pairs.map(([code, label]) => {
    return { code, label, acceptedSpellings: [], isMissing: false };
  });
}

/** Builds a DictionaryMatch entry fixture. */
export function makeEntry(
  options: Partial<DictionaryMatch.Entry> &
    Pick<DictionaryMatch.Entry, "entryId" | "entryName">,
): DictionaryMatch.Entry {
  return {
    dictionaryId: NYS,
    dictionaryRank: 0,
    columnNames: [],
    kind: "categorical",
    position: 0,
    codeLists: [],
    ...options,
  };
}

/** Numeric sex code list fixture. */
export const SEX_129 = {
  /** ID used by the dictionary match module test assertions. */
  id: "list-129" as DataDictionaryCodeList.Id,
  /** Name used by the dictionary match module test assertions. */
  name: "Sex (1/2/9)",
  /** Pairs used by the dictionary match module test assertions. */
  pairs: makePairs([
    ["1", "Male"],
    ["2", "Female"],
    ["9", "Unknown"],
  ]),
};

/** Letter sex code list fixture. */
export const SEX_MFU = {
  /** ID used by the dictionary match module test assertions. */
  id: "list-mfu" as DataDictionaryCodeList.Id,
  /** Name used by the dictionary match module test assertions. */
  name: "Sex (M/F/U)",
  /** Pairs used by the dictionary match module test assertions. */
  pairs: makePairs([
    ["M", "Male"],
    ["F", "Female"],
    ["U", "Unknown"],
  ]),
};

/** Profiled numeric GENDER column fixture. */
export const GENDER = makeProfile("GENDER", [
  ["1", 611],
  ["2", 577],
  ["9", 16],
]);
