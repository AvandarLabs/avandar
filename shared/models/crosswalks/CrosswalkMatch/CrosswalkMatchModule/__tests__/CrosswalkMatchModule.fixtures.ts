import type { CrosswalkColumn } from "$/models/crosswalks/CrosswalkColumn/CrosswalkColumn.ts";
import type { CrosswalkMatch } from "$/models/crosswalks/CrosswalkMatch/CrosswalkMatch.ts";
import type { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile.ts";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary.ts";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList.ts";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry.ts";
import type { DictionaryMatch } from "$/models/dataDictionaries/DictionaryMatch/DictionaryMatch.ts";
import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";

/** Builds a synthetic column profile for CrosswalkMatch tests. */
export function makeColumnProfile(
  columnName: string,
  dataType: ColumnProfile.T["dataType"],
  values?: ReadonlyArray<readonly [string, number]>,
): ColumnProfile.T {
  const listed = values?.map(([value, rowCount]) => {
    return { value, rowCount };
  });
  const rowCount = listed
    ? listed.reduce((sum, item) => {
        return sum + item.rowCount;
      }, 0)
    : 100;
  return {
    datasetId: "dataset-kings" as Dataset.Id,
    datasetName: "Kings 2026-03",
    columnName,
    dataType,
    rowCount,
    nonNullCount: rowCount,
    distinctCount: listed?.length ?? 100,
    values: listed,
    dateShare: undefined,
    numberRange: undefined,
  };
}

/** Builds code-label pairs for CrosswalkMatch code list fixtures. */
export function makeCodeListPairs(
  pairs: ReadonlyArray<readonly [string, string]>,
): DataDictionaryCodeList.Pair[] {
  return pairs.map(([code, label]) => {
    return { code, label, acceptedSpellings: [], isMissing: false };
  });
}

/** Target column ID for case_id fixtures. */
export const CASE = "c-case" as CrosswalkColumn.Id;

/** Target column ID for sex fixtures. */
export const SEX = "c-sex" as CrosswalkColumn.Id;

/** Target column ID for onset date fixtures. */
export const ONSET = "c-onset" as CrosswalkColumn.Id;

/** Target column ID for ZIP fixtures. */
export const ZIP = "c-zip" as CrosswalkColumn.Id;

/** Target column ID for county fixtures. */
export const COUNTY = "c-county" as CrosswalkColumn.Id;

/** Numeric 1/2/9 sex code list fixture. */
export const SEX_129 = {
  /** ID used by the crosswalk match module test assertions. */
  id: "list-129" as DataDictionaryCodeList.Id,
  /** Name used by the crosswalk match module test assertions. */
  name: "Sex (1/2/9)",
  /** Pairs used by the crosswalk match module test assertions. */
  pairs: makeCodeListPairs([
    ["1", "Male"],
    ["2", "Female"],
    ["9", "Unknown"],
  ]),
};

/** Letter M/F/U sex code list fixture. */
export const SEX_MFU = {
  /** ID used by the crosswalk match module test assertions. */
  id: "list-mfu" as DataDictionaryCodeList.Id,
  /** Name used by the crosswalk match module test assertions. */
  name: "Sex (M/F/U)",
  /** Pairs used by the crosswalk match module test assertions. */
  pairs: makeCodeListPairs([
    ["M", "Male"],
    ["F", "Female"],
    ["U", "Unknown"],
  ]),
};

/** Dictionary entry fixture governing the sex column. */
export const ENTRY_SEX: DictionaryMatch.Entry = {
  dictionaryId: "dict-nys" as DataDictionary.Id,
  dictionaryRank: 0,
  entryId: "entry-sex" as DataDictionaryEntry.Id,
  entryName: "sex",
  columnNames: ["GENDER"],
  kind: "categorical",
  position: 0,
  codeLists: [SEX_129, SEX_MFU],
};

/** The reference dataset's columns, the combined dataset's targets. */
export const TARGETS: CrosswalkMatch.Target[] = [
  { columnId: CASE, profile: makeColumnProfile("case_id", "varchar") },
  {
    columnId: SEX,
    profile: makeColumnProfile("sex", "bigint", [
      ["1", 60],
      ["2", 40],
    ]),
  },
  { columnId: ONSET, profile: makeColumnProfile("rash_onset_date", "date") },
  {
    columnId: ZIP,
    profile: makeColumnProfile("zip", "varchar", [
      ["00501", 3],
      ["10451", 7],
    ]),
  },
];

/** Kings ZIP column profile stored as unpadded integers. */
export const KINGS_ZIP = makeColumnProfile("zip", "bigint", [
  ["501", 2],
  ["10451", 8],
]);

/** A Kings line list's columns, the sources. */
export const SOURCES: ColumnProfile.T[] = [
  makeColumnProfile("CaseNo", "varchar"),
  makeColumnProfile("pt_sex_cd", "bigint", [
    ["1", 55],
    ["2", 45],
  ]),
  makeColumnProfile("onset_dt", "varchar"),
  KINGS_ZIP,
];
