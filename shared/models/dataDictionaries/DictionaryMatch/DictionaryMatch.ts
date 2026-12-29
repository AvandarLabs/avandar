/* oxlint-disable typescript/no-namespace, import/export */
import type {
  DictionaryMatchEntry,
  DictionaryMatchFit,
  DictionaryMatchT,
} from "$/models/dataDictionaries/DictionaryMatch/DictionaryMatch.types.ts";

export { DictionaryMatchModule as DictionaryMatch } from "$/models/dataDictionaries/DictionaryMatch/DictionaryMatchModule/DictionaryMatchModule.ts";

/** Public namespace for matching dataset columns to dictionary entries. */
export namespace DictionaryMatch {
  /** Public type for t. */
  export type T = DictionaryMatchT;
  /** Public type for entry. */
  export type Entry = DictionaryMatchEntry;
  /** Public type for fit. */
  export type Fit = DictionaryMatchFit;
}
