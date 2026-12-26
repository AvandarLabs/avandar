/* oxlint-disable typescript/no-namespace, import/export */
import type {
  DictionaryProposalCodeList,
  DictionaryProposalCodeListStatus,
  DictionaryProposalCodings,
  DictionaryProposalEntry,
  DictionaryProposalEntryNameIssue,
  DictionaryProposalLabels,
  DictionaryProposalLabelSuggestions,
  DictionaryProposalMeaningMatch,
  DictionaryProposalSuggestionReason,
  DictionaryProposalT,
  DictionaryProposalValueLabel,
} from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal.types.ts";

export { DictionaryProposalModule as DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposalModule/DictionaryProposalModule.ts";

/** Public namespace for a dictionary learned from datasets, before saving. */
export namespace DictionaryProposal {
  /** Public type for t. */
  export type T = DictionaryProposalT;
  /** Public type for entry. */
  export type Entry = DictionaryProposalEntry;
  /** Public type for entry name issue. */
  export type EntryNameIssue = DictionaryProposalEntryNameIssue;
  /** Public type for suggestion reason. */
  export type SuggestionReason = DictionaryProposalSuggestionReason;
  /** Public type for code list. */
  export type CodeList = DictionaryProposalCodeList;
  /** Public type for codings. */
  export type Codings = DictionaryProposalCodings;
  /** Public type for value label. */
  export type ValueLabel = DictionaryProposalValueLabel;
  /** Public type for labels. */
  export type Labels = DictionaryProposalLabels;
  /** Public type for code list status. */
  export type CodeListStatus = DictionaryProposalCodeListStatus;
  /** Public type for meaning match. */
  export type MeaningMatch = DictionaryProposalMeaningMatch;
  /** Public type for label suggestions. */
  export type LabelSuggestions = DictionaryProposalLabelSuggestions;
}
