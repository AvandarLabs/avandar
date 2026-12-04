import { CrosswalkSql } from "$/models/crosswalks/CrosswalkSql/CrosswalkSql.ts";
import type { CrosswalkColumn } from "$/models/crosswalks/CrosswalkColumn/CrosswalkColumn.ts";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping.ts";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList.ts";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry.ts";

/** Builds a code-label pair fixture for CrosswalkSql tests. */
export function makePair(
  code: string,
  label: string,
  acceptedSpellings: string[] = [],
): DataDictionaryCodeList.Pair {
  return { code, label, acceptedSpellings, isMissing: false };
}

/** Primary numeric sex code list fixture (1/2/9). */
export const SEX_129 = [
  makePair("1", "Male"),
  makePair("2", "Female"),
  makePair("9", "Unknown"),
];

/** Secondary letter sex code list fixture (M/F/X). */
export const SEX_MFU = [
  makePair("M", "male", ["man"]),
  makePair("F", "Female"),
  makePair("X", "Other"),
];

/** Primary sex code list UUID fixture. */
export const LIST_129 = "11111111-1111-4111-8111-111111111111";

/** Secondary sex code list UUID fixture. */
export const LIST_MFU = "22222222-2222-4222-8222-222222222222";

/** Sex dictionary entry UUID fixture. */
export const ENTRY_SEX =
  "33333333-3333-4333-8333-333333333333" as DataDictionaryEntry.Id;

/** Code list lookup map shared across CrosswalkSql tests. */
export const CODE_LISTS: CrosswalkSql.CodeLists = {
  codeListsById: new Map([
    [LIST_129, { pairs: SEX_129 }],
    [LIST_MFU, { pairs: SEX_MFU }],
  ]),
  primaryCodeListIdByEntryId: new Map([[ENTRY_SEX as string, LIST_129]]),
};

/** Builds a CrosswalkSql column descriptor fixture. */
export function makeColumn(
  name: string,
  dataType: CrosswalkSql.Column["dataType"],
  entryId?: DataDictionaryEntry.Id,
): CrosswalkSql.Column {
  return { id: `col-${name}` as CrosswalkColumn.Id, name, dataType, entryId };
}

/** Builds a column fill fixture with optional overrides. */
export function makeColumnFill(
  sourceColumn: string,
  changes: Readonly<
    Partial<Extract<CrosswalkMapping.Fill, { kind: "column" }>>
  > = {},
): CrosswalkMapping.Fill {
  return {
    kind: "column",
    sourceColumn,
    convert: undefined,
    codeListId: undefined,
    holdsLabels: false,
    ...changes,
  };
}

/** Compiles one fill expression against the shared `CODE_LISTS` fixture. */
export function makeFillSql(
  fill: CrosswalkMapping.Fill | undefined,
  column: CrosswalkSql.Column,
  codesOutputAs: "labels" | "codes" = "labels",
): string {
  return CrosswalkSql.toFillSql({ ...CODE_LISTS, fill, column, codesOutputAs });
}
