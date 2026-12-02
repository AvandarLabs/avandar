import { uuid } from "$/lib/uuid.ts";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary.ts";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList.ts";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry.ts";
import type { Workspace } from "$/models/Workspace/Workspace.ts";

/** Workspace id shared across DataDictionary tests. */
export const WORKSPACE_ID = uuid<Workspace.Id>();

/** Dictionary id shared across DataDictionary tests. */
export const DICTIONARY_ID = uuid<DataDictionary.Id>();

/** Fixed timestamp shared across DataDictionary tests. */
export const NOW = "2026-11-11T10:00:00.000Z";

/** Builds a simple code/label pair. */
export function makePair(
  code: string,
  label: string,
): DataDictionaryCodeList.Pair {
  return { code, label, acceptedSpellings: [], isMissing: false };
}

/** Builds a test entry draft with defaults. */
export function makeEntryDraft(
  overrides: Partial<DataDictionary.EntryDraft> = {},
): DataDictionary.EntryDraft {
  return {
    id: uuid<DataDictionaryEntry.Id>(),
    name: "sex",
    columnNames: [],
    kind: "categorical",
    unit: "",
    validMin: undefined,
    validMax: undefined,
    description: "",
    codings: [],
    ...overrides,
  };
}

/** Builds a test code list draft with defaults. */
export function makeListDraft(
  overrides: Partial<DataDictionary.CodeListDraft> = {},
): DataDictionary.CodeListDraft {
  return {
    id: uuid<DataDictionaryCodeList.Id>(),
    name: "Sex (1/2)",
    isOrdered: false,
    pairs: [makePair("1", "Male"), makePair("2", "Female")],
    ...overrides,
  };
}
