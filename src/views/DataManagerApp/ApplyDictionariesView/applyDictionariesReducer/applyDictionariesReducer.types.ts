import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

/** The steps of applying dictionaries, in order. */
export type ApplyStep = "match" | "unmatched" | "save";

/** The entry chosen for one column, and how it is applied. */
export type ColumnPick = {
  dictionaryId: DataDictionary.Id;
  entryId: DataDictionaryEntry.Id;
  codeListId: DataDictionaryCodeList.Id | undefined;
  direction: DictionaryBinding.Direction;
  /** Whether the values are converted or only explained. */
  mode: DictionaryBinding.Mode;
  /** Whether the direction was read from the data rather than chosen. */
  isDirectionFromData: boolean;
  /** Whether a converted column keeps a `<column>_original` copy. */
  keepsOriginal: boolean;
};

/** How the user resolved one value no pair matches. */
export type ValueResolution =
  | { action: "keep" }
  | { action: "empty" }
  | { action: "map"; code: string }
  | { action: "add"; text: string };

/** Where a dataset's conversions are saved. */
export type SaveTarget = "linked" | "in_place";

/** One column's resolutions, by value key. */
export type ColumnResolutions = Readonly<Record<string, ValueResolution>>;

/** Everything the apply flow remembers while the user works. */
export type ApplyDictionariesState = {
  step: ApplyStep;
  /** The dictionaries in use, in order. Undefined until columns match. */
  dictionaryIds: readonly DataDictionary.Id[] | undefined;
  /** Each picked column's pick, by dataset column id. */
  picks: Readonly<Record<string, ColumnPick>>;
  selectedColumnId: DatasetColumn.Id | undefined;
  isShowingUnmatched: boolean;
  /** The mode a newly picked coded column starts in. */
  defaultMode: DictionaryBinding.Mode;
  /** Resolved values, by dataset column id, then value key. */
  resolutions: Readonly<Record<string, ColumnResolutions>>;
  saveTarget: SaveTarget | undefined;
  /** The linked dataset's name as typed; undefined uses the default. */
  linkedDatasetName: string | undefined;
  /** Whether the user ticked that changing in place affects everyone. */
  hasConfirmedWorkspaceChange: boolean;
  isPreviewOpen: boolean;
};

/** Everything that changes the apply flow. */
export type ApplyDictionariesAction =
  | {
      /** The columns are matched. Ignored once a first match has landed. */
      type: "matches_ready";
      dictionaryIds: readonly DataDictionary.Id[];
      picks: Readonly<Record<string, ColumnPick>>;
      selectedColumnId: DatasetColumn.Id | undefined;
      defaultMode: DictionaryBinding.Mode;
      resolutions: Readonly<Record<string, ColumnResolutions>>;
      saveTarget: SaveTarget | undefined;
    }
  /** Picks a match, or clears it when it is already the column's pick. */
  | { type: "toggle_pick"; columnId: DatasetColumn.Id; pick: ColumnPick }
  /** Sets or clears a column's pick, as a select does. */
  | {
      type: "set_pick";
      columnId: DatasetColumn.Id;
      pick: ColumnPick | undefined;
    }
  | { type: "select_column"; columnId: DatasetColumn.Id }
  /** Adds a dictionary and the picks it brings to columns with none. */
  | {
      type: "add_dictionary";
      dictionaryId: DataDictionary.Id;
      picks: Readonly<Record<string, ColumnPick>>;
    }
  /** Stops using a dictionary and clears every pick from it. */
  | { type: "remove_dictionary"; dictionaryId: DataDictionary.Id }
  | { type: "toggle_unmatched" }
  | { type: "go_to_step"; step: ApplyStep }
  | {
      type: "set_mode";
      columnId: DatasetColumn.Id;
      mode: DictionaryBinding.Mode;
    }
  /** Convert all, or attach every dictionary only as reference. */
  | { type: "set_all_modes"; mode: DictionaryBinding.Mode }
  | {
      type: "set_direction";
      columnId: DatasetColumn.Id;
      direction: DictionaryBinding.Direction;
    }
  | {
      type: "set_keeps_original";
      columnId: DatasetColumn.Id;
      keepsOriginal: boolean;
    }
  | {
      type: "resolve_value";
      columnId: DatasetColumn.Id;
      valueKey: string;
      resolution: ValueResolution;
    }
  | { type: "set_save_target"; saveTarget: SaveTarget }
  | { type: "set_linked_name"; name: string }
  | { type: "set_workspace_change_confirmed"; isConfirmed: boolean }
  | { type: "set_preview_open"; isOpen: boolean };
