import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry";
import type { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { UUID } from "@avandar/utils";

/** The create flow's steps, in order. */
export type NewDictionaryStep =
  | "pick"
  | "review"
  | "label"
  | "describe"
  | "save";

/**
 * The user's answer to sending suggestions online, asked on the first
 * online send of the flow and kept until the flow closes.
 */
export type SuggestionConsent = "not_asked" | "approved" | "declined";

/**
 * Names one reading of the picked datasets. Meaning matches carry the id of
 * the read they were asked for, so matches that arrive after the datasets
 * were read again, or after Keep apart, cannot reapply to a newer proposal.
 */
export type ProposalReadId = UUID<"ProposalRead">;

/**
 * Everything the create flow holds while someone learns a dictionary from
 * datasets. Nothing is written anywhere until the Save step.
 */
export type NewDictionaryState = {
  step: NewDictionaryStep;
  /** The dataset whose menu opened the flow. While set, there is no Pick. */
  originDatasetId: Dataset.Id | undefined;
  pickedDatasetIds: Dataset.Id[];
  /** Undefined until the picked datasets are read. */
  proposal: DictionaryProposal.T | undefined;
  /** The read that made the proposal. Undefined until then. */
  readId: ProposalReadId | undefined;
  /**
   * Each Keep apart's entry names, normalized. A meaning match naming two
   * of one group is dropped. Emptied when the datasets are read again.
   */
  keptApartNameGroups: string[][];
  labels: DictionaryProposal.Labels;
  selectedCodeListKey: string | undefined;
  name: string;
  description: string;
  suggestionConsent: SuggestionConsent;
  /** Whether saving goes on to apply the dictionary to the datasets. */
  appliesNext: boolean;
};

/** Everything the create flow's steps can change. */
export type NewDictionaryAction =
  | { type: "toggle_dataset"; datasetId: Dataset.Id }
  | {
      type: "datasets_read";
      proposal: DictionaryProposal.T;
      /** The datasets that were read. The read is ignored unless picked. */
      datasetIds: readonly Dataset.Id[];
      /** Names this read, so matches found for it can be told apart. */
      readId: ProposalReadId;
      defaultName: string;
    }
  | { type: "go_to_step"; step: NewDictionaryStep }
  /** The dataset that opened the flow cannot be read. Start at Pick. */
  | { type: "origin_dataset_unavailable" }
  /**
   * Reading these datasets failed. Back to Pick with them still picked, so
   * the user can try again. Ignored once a read has made the current
   * proposal, and for datasets that are no longer the picked ones.
   */
  | { type: "read_failed"; datasetIds: readonly Dataset.Id[] }
  | { type: "learn_from_more" }
  | { type: "rename_entry"; entryKey: string; name: string }
  | { type: "set_entry_kind"; entryKey: string; kind: DataDictionaryEntry.Kind }
  | { type: "set_entry_included"; entryKey: string; isIncluded: boolean }
  /** Includes or leaves out every entry, for the select-all checkbox. */
  | { type: "set_all_entries_included"; isIncluded: boolean }
  | { type: "keep_apart"; entryKey: string }
  | { type: "set_entry_description"; entryKey: string; description: string }
  | {
      type: "descriptions_suggested";
      /** The read of the proposal the descriptions were asked for. */
      readId: ProposalReadId | undefined;
      suggestions: ReadonlyArray<{ entryKey: string; description: string }>;
      /**
       * The entries whose typed description the user agreed to have
       * rewritten. A typed description of any other entry is kept.
       */
      rewritableEntryKeys: readonly string[];
    }
  | {
      type: "meaning_matches_found";
      matches: readonly DictionaryProposal.MeaningMatch[];
      /** The read of the proposal the matches were found for. */
      readId: ProposalReadId;
    }
  | { type: "select_code_list"; codeListKey: string }
  | {
      type: "set_value_label";
      codeListKey: string;
      code: string;
      label: string;
    }
  | {
      type: "set_value_missing";
      codeListKey: string;
      code: string;
      isMissing: boolean;
    }
  | {
      type: "labels_suggested";
      codeListKey: string;
      /** The one entry using the list, which gets the description. */
      entryKey: string | undefined;
      /** The read of the proposal the labels were asked for. */
      readId: ProposalReadId | undefined;
      suggestions: DictionaryProposal.LabelSuggestions;
    }
  | { type: "accept_code_list"; codeListKey: string }
  | { type: "set_name"; name: string }
  | { type: "set_description"; description: string }
  | { type: "set_applies_next"; appliesNext: boolean }
  | { type: "suggestion_consent_decided"; isApproved: boolean };

/** Action handler table keyed by `NewDictionaryAction["type"]`. */
export type NewDictionaryHandlers = {
  [Type in NewDictionaryAction["type"]]: (
    state: NewDictionaryState,
    action: Extract<NewDictionaryAction, { type: Type }>,
  ) => NewDictionaryState;
};
