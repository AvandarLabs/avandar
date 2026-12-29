/* oxlint-disable typescript/no-namespace, import/export */
import type {
  DataDictionaryCodeListDraft,
  DataDictionaryDraft,
  DataDictionaryDraftIssue,
  DataDictionaryDraftWarning,
  DataDictionaryEntryCodingDraft,
  DataDictionaryEntryDraft,
  DataDictionaryId,
  DataDictionaryModel,
  DataDictionarySaveErrorHint,
  DataDictionarySavePayload,
} from "$/models/dataDictionaries/DataDictionary/DataDictionary.types.ts";

export { DataDictionaryParsers } from "$/models/dataDictionaries/DataDictionary/DataDictionaryParsers.ts";
export { DataDictionaryModule as DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionaryModule/DataDictionaryModule.ts";

/** Public namespace for data dictionaries and their editable drafts. */
export namespace DataDictionary {
  /** Public type for t. */
  export type T<K extends keyof DataDictionaryModel = "Read"> =
    DataDictionaryModel[K];
  /** Public type for ID. */
  export type Id = DataDictionaryId;
  /** Public type for draft. */
  export type Draft = DataDictionaryDraft;
  /** Public type for entry draft. */
  export type EntryDraft = DataDictionaryEntryDraft;
  /** Public type for code list draft. */
  export type CodeListDraft = DataDictionaryCodeListDraft;
  /** Public type for coding draft. */
  export type CodingDraft = DataDictionaryEntryCodingDraft;
  /** Public type for draft issue. */
  export type DraftIssue = DataDictionaryDraftIssue;
  /** Public type for draft warning. */
  export type DraftWarning = DataDictionaryDraftWarning;
  /** Public type for save payload. */
  export type SavePayload = DataDictionarySavePayload;
  /** Public type for save error hint. */
  export type SaveErrorHint = DataDictionarySaveErrorHint;
}
