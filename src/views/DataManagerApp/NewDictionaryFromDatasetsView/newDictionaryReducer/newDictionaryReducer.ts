import { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile";
import { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  NewDictionaryAction,
  NewDictionaryHandlers,
  NewDictionaryState,
  NewDictionaryStep,
  ProposalReadId,
  SuggestionConsent,
} from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/newDictionaryReducer/newDictionaryReducer.types";

export type {
  NewDictionaryAction,
  NewDictionaryState,
  NewDictionaryStep,
  ProposalReadId,
  SuggestionConsent,
};

/**
 * Whether two lists hold the same datasets, in any order. A reply that comes
 * back for other datasets than the current ones is stale. The create flow
 * hook also checks it before it asks for meaning matches.
 */
export function isSameDatasetSet(
  datasetIds: readonly Dataset.Id[],
  otherDatasetIds: readonly Dataset.Id[],
): boolean {
  return (
    datasetIds.length === otherDatasetIds.length &&
    datasetIds.every((datasetId) => {
      return otherDatasetIds.includes(datasetId);
    })
  );
}

function _toNameKeys(proposal: DictionaryProposal.T): Map<string, string> {
  return new Map(
    proposal.entries.map((entry) => {
      return [entry.key, ColumnProfile.normalizeValue(entry.name)];
    }),
  );
}

/** The normalized names of the entry kept apart and of those split from it. */
function _buildKeptApartGroup(
  before: DictionaryProposal.T,
  after: DictionaryProposal.T,
  entryKey: string,
): string[] {
  const nameKeysBefore = _toNameKeys(before);
  return [..._toNameKeys(after)].flatMap(([key, nameKey]) => {
    return key === entryKey || !nameKeysBefore.has(key) ? [nameKey] : [];
  });
}

function _dropKeptApartMatches(
  matches: readonly DictionaryProposal.MeaningMatch[],
  groups: readonly string[][],
): DictionaryProposal.MeaningMatch[] {
  return matches.filter((match) => {
    const nameKey = ColumnProfile.normalizeValue(match.name);
    const sameAsKey = ColumnProfile.normalizeValue(match.sameAs);
    return !groups.some((group) => {
      return group.includes(nameKey) && group.includes(sameAsKey);
    });
  });
}

/**
 * Whether an included entry has a value list to map. When none does, the
 * flow goes from Review straight to Describe, which is never skipped.
 */
export function hasValuesToMap(proposal: DictionaryProposal.T): boolean {
  return DictionaryProposal.getCodings(proposal).codeLists.length > 0;
}

/** The state with a new proposal, its labels filled in, a list selected. */
function _withProposal(
  state: NewDictionaryState,
  proposal: DictionaryProposal.T,
): NewDictionaryState {
  const { codeLists } = DictionaryProposal.getCodings(proposal);
  const isSelectionKept = codeLists.some((codeList) => {
    return codeList.key === state.selectedCodeListKey;
  });
  return {
    ...state,
    proposal,
    labels: DictionaryProposal.withDefaultLabels(state.labels, codeLists),
    selectedCodeListKey: isSelectionKept
      ? state.selectedCodeListKey
      : codeLists[0]?.key,
  };
}

function _editProposal(
  state: NewDictionaryState,
  edit: (proposal: DictionaryProposal.T) => DictionaryProposal.T,
): NewDictionaryState {
  return state.proposal ? _withProposal(state, edit(state.proposal)) : state;
}

function _toggleDataset(
  datasetIds: readonly Dataset.Id[],
  datasetId: Dataset.Id,
): Dataset.Id[] {
  return datasetIds.includes(datasetId)
    ? datasetIds.filter((current) => {
        return current !== datasetId;
      })
    : [...datasetIds, datasetId];
}

function _acceptAndSelectNext(
  state: NewDictionaryState,
  codeListKey: string,
): NewDictionaryState {
  const keys = state.proposal
    ? DictionaryProposal.getCodings(state.proposal).codeLists.map(
        (codeList) => {
          return codeList.key;
        },
      )
    : [];
  return {
    ...state,
    labels: DictionaryProposal.acceptCodeList(state.labels, codeListKey),
    selectedCodeListKey: keys[keys.indexOf(codeListKey) + 1] ?? codeListKey,
  };
}

function _applySuggestedLabels(
  state: NewDictionaryState,
  action: Extract<NewDictionaryAction, { type: "labels_suggested" }>,
): NewDictionaryState {
  const { codeListKey, entryKey, suggestions } = action;
  // Labels asked for an earlier read describe a proposal that is gone.
  if (state.readId !== action.readId) {
    return state;
  }
  const withLabels = {
    ...state,
    labels: DictionaryProposal.applyLabelSuggestions(state.labels, {
      codeListKey,
      suggestions,
    }),
  };
  if (!entryKey || suggestions.description === "") {
    return withLabels;
  }
  return _editProposal(withLabels, (proposal) => {
    return DictionaryProposal.suggestEntryDescription(proposal, {
      entryKey,
      description: suggestions.description,
    });
  });
}

function _applySuggestedDescriptions(
  state: NewDictionaryState,
  action: Extract<NewDictionaryAction, { type: "descriptions_suggested" }>,
): NewDictionaryState {
  // Descriptions asked for an earlier read describe a proposal that is gone.
  if (state.readId !== action.readId) {
    return state;
  }
  return _editProposal(state, (proposal) => {
    return action.suggestions.reduce((current, suggestion) => {
      return DictionaryProposal.suggestEntryDescription(current, {
        ...suggestion,
        isRewriteAllowed: action.rewritableEntryKeys.includes(
          suggestion.entryKey,
        ),
      });
    }, proposal);
  });
}

const HANDLERS: NewDictionaryHandlers = {
  toggle_dataset: (state, action) => {
    const pickedDatasetIds = _toggleDataset(
      state.pickedDatasetIds,
      action.datasetId,
    );
    return { ...state, pickedDatasetIds };
  },
  datasets_read: (state, action) => {
    if (!isSameDatasetSet(state.pickedDatasetIds, action.datasetIds)) {
      return state;
    }
    const name = state.name || action.defaultName;
    return {
      ..._withProposal(state, action.proposal),
      readId: action.readId,
      keptApartNameGroups: [],
      step: "review",
      name,
    };
  },
  go_to_step: (state, action) => {
    return { ...state, step: action.step };
  },
  origin_dataset_unavailable: (state) => {
    return {
      ...state,
      step: "pick",
      originDatasetId: undefined,
      pickedDatasetIds: [],
    };
  },
  read_failed: (state, action) => {
    if (
      state.readId !== undefined ||
      !isSameDatasetSet(state.pickedDatasetIds, action.datasetIds)
    ) {
      return state;
    }
    return { ...state, step: "pick", originDatasetId: undefined };
  },
  learn_from_more: (state) => {
    return { ...state, step: "pick", originDatasetId: undefined };
  },
  rename_entry: (state, action) => {
    // Code list keys do not depend on entry names, so labels stay put.
    return _editProposal(state, (proposal) => {
      return DictionaryProposal.renameEntry(proposal, action);
    });
  },
  set_entry_kind: (state, action) => {
    return _editProposal(state, (proposal) => {
      return DictionaryProposal.setEntryKind(proposal, action);
    });
  },
  set_entry_included: (state, action) => {
    return _editProposal(state, (proposal) => {
      return DictionaryProposal.setEntryIncluded(proposal, action);
    });
  },
  set_all_entries_included: (state, action) => {
    return _editProposal(state, (proposal) => {
      return proposal.entries.reduce((current, entry) => {
        return DictionaryProposal.setEntryIncluded(current, {
          entryKey: entry.key,
          isIncluded: action.isIncluded,
        });
      }, proposal);
    });
  },
  keep_apart: (state, action) => {
    if (!state.proposal) {
      return state;
    }
    const proposal = DictionaryProposal.keepApart(
      state.proposal,
      action.entryKey,
    );
    const group = _buildKeptApartGroup(
      state.proposal,
      proposal,
      action.entryKey,
    );
    return {
      ..._withProposal(state, proposal),
      keptApartNameGroups: [...state.keptApartNameGroups, group],
    };
  },
  set_entry_description: (state, action) => {
    return _editProposal(state, (proposal) => {
      return DictionaryProposal.setEntryDescription(proposal, action);
    });
  },
  descriptions_suggested: _applySuggestedDescriptions,
  meaning_matches_found: (state, action) => {
    // Matches for an older read are dropped, even for the same datasets, and
    // so are matches that would rejoin what Keep apart separated.
    if (state.proposal === undefined || state.readId !== action.readId) {
      return state;
    }
    const matches = _dropKeptApartMatches(
      action.matches,
      state.keptApartNameGroups,
    );
    return _editProposal(state, (proposal) => {
      return DictionaryProposal.applyMeaningMatches(proposal, matches);
    });
  },
  select_code_list: (state, action) => {
    return { ...state, selectedCodeListKey: action.codeListKey };
  },
  set_value_label: (state, action) => {
    return {
      ...state,
      labels: DictionaryProposal.setValueLabel(state.labels, action),
    };
  },
  set_value_missing: (state, action) => {
    return {
      ...state,
      labels: DictionaryProposal.setValueMissing(state.labels, action),
    };
  },
  labels_suggested: _applySuggestedLabels,
  accept_code_list: (state, action) => {
    return _acceptAndSelectNext(state, action.codeListKey);
  },
  set_name: (state, action) => {
    return { ...state, name: action.name };
  },
  set_description: (state, action) => {
    return { ...state, description: action.description };
  },
  set_applies_next: (state, action) => {
    return { ...state, appliesNext: action.appliesNext };
  },
  suggestion_consent_decided: (state, action) => {
    const suggestionConsent = action.isApproved ? "approved" : "declined";
    return { ...state, suggestionConsent };
  },
};

/**
 * The create flow's state when it opens: at Pick, or at Review with the
 * dataset already picked when the flow was opened from a dataset's menu.
 * `useReducer`'s initializer in `NewDictionaryFromDatasetsView`.
 */
export function makeInitialNewDictionaryState(
  originDatasetId: Dataset.Id | undefined,
): NewDictionaryState {
  return {
    step: originDatasetId ? "review" : "pick",
    originDatasetId,
    pickedDatasetIds: originDatasetId ? [originDatasetId] : [],
    proposal: undefined,
    readId: undefined,
    keptApartNameGroups: [],
    labels: {},
    selectedCodeListKey: undefined,
    name: "",
    description: "",
    suggestionConsent: "not_asked",
    appliesNext: true,
  };
}

/**
 * The create flow's reducer: every change a step makes, from picking a
 * dataset to typing a label. `NewDictionaryFromDatasetsView` owns it and
 * hands its state and dispatch to each step.
 */
export function newDictionaryReducer(
  state: NewDictionaryState,
  action: NewDictionaryAction,
): NewDictionaryState {
  // Each handler takes the action of its own type. TypeScript cannot tie a
  // lookup by `action.type` to that pairing, so the handler is widened here.
  const handler = HANDLERS[action.type] as (
    current: NewDictionaryState,
    currentAction: NewDictionaryAction,
  ) => NewDictionaryState;
  return handler(state, action);
}
