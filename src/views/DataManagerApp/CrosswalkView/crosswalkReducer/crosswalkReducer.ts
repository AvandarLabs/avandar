import { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import {
  addColumn,
  addDatasets,
  changeColumn,
  changeSettings,
  chooseReference,
  confirmLayout,
  ensureReference,
  removeColumn,
  removeDataset,
  reopenLayout,
  seedColumns,
  setFill,
  skipLayout,
  updateMappings,
} from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkDraftActions";
import {
  applyLayoutValues,
  applyMeaningMatches,
} from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/prefillCrosswalkLayout";
import type {
  CrosswalkAction,
  CrosswalkState,
} from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";

type Handlers = {
  [Type in CrosswalkAction["type"]]: (
    state: CrosswalkState,
    action: Extract<CrosswalkAction, { type: Type }>,
  ) => CrosswalkState;
};

/**
 * The view's starting state. A saved crosswalk's draft is also what was
 * last saved; a new one has nothing saved yet.
 */
export function makeInitialCrosswalkState(
  draft: CrosswalkDraft.T,
  options: Readonly<{ isSaved: boolean }>,
): CrosswalkState {
  const startingDraft = { ...draft, isSaved: options.isSaved };
  return {
    draft: startingDraft,
    savedDraft: options.isSaved ? startingDraft : undefined,
    readLayoutIds: [],
  };
}

/** Whether the draft holds changes that are not saved. */
export function isCrosswalkDirty(state: CrosswalkState): boolean {
  return (
    state.savedDraft === undefined ||
    !CrosswalkDraft.isSameContent(state.draft, state.savedDraft)
  );
}

/**
 * Whether another layout can become the reference: only while no other
 * layout is mapped and none is hidden from the user, since their fills
 * were made against this one.
 */
export function canChangeReference(draft: CrosswalkDraft.T): boolean {
  return (
    draft.hiddenLayoutCount === 0 &&
    !draft.layouts.some((layout) => {
      return !layout.isReference && layout.status === "mapped";
    })
  );
}

/** The state with a new draft, forgetting reads of layouts that are gone. */
function _withDraft({
  state,
  draft,
}: Readonly<{
  state: CrosswalkState;
  draft: CrosswalkDraft.T;
}>): CrosswalkState {
  if (draft === state.draft) {
    return state;
  }
  const layoutIds = new Set(
    draft.layouts.map((layout) => {
      return layout.id;
    }),
  );
  return {
    ...state,
    draft,
    readLayoutIds: state.readLayoutIds.filter((layoutId) => {
      return layoutIds.has(layoutId);
    }),
  };
}

/** Drops layouts the save found hidden, along with any local fills for them. */
function _omitHiddenLayouts({
  draft,
  hiddenLayoutIds,
}: Readonly<{
  draft: CrosswalkDraft.T;
  hiddenLayoutIds: ReadonlySet<string>;
}>): CrosswalkDraft.T {
  if (hiddenLayoutIds.size === 0) {
    return draft;
  }
  return {
    ...draft,
    layouts: draft.layouts.filter((layout) => {
      return !hiddenLayoutIds.has(layout.id);
    }),
    mappings: Object.fromEntries(
      Object.entries(draft.mappings).filter(([layoutId]) => {
        return !hiddenLayoutIds.has(layoutId);
      }),
    ),
  };
}

const HANDLERS: Handlers = {
  hidden_layout_count_changed: (state, { hiddenLayoutCount }) => {
    if (state.draft.hiddenLayoutCount === hiddenLayoutCount) {
      return state;
    }
    const draft = { ...state.draft, hiddenLayoutCount };
    return {
      ...state,
      draft:
        state.draft.hiddenLayoutCount === undefined &&
        draft.columns.length === 0
          ? ensureReference(draft)
          : draft,
      savedDraft: state.savedDraft && {
        ...state.savedDraft,
        hiddenLayoutCount,
      },
    };
  },
  renamed: (state, action) => {
    return _withDraft({ state, draft: { ...state.draft, name: action.name } });
  },
  datasets_added: (state, action) => {
    return _withDraft({
      state,
      draft: addDatasets(state.draft, action.datasetIds, action.context),
    });
  },
  dataset_removed: (state, action) => {
    return _withDraft({
      state,
      draft: removeDataset(state.draft, action.datasetId),
    });
  },
  reference_chosen: (state, action) => {
    const draft = canChangeReference(state.draft)
      ? chooseReference(state.draft, action.layoutId)
      : state.draft;
    return draft === state.draft
      ? state
      : { ...state, draft, readLayoutIds: [] };
  },
  columns_seeded: (state, action) => {
    return _withDraft({
      state,
      draft: seedColumns(
        state.draft,
        action.bindingsByColumnName,
        action.context,
      ),
    });
  },
  values_read: (state, action) => {
    const isKnown = state.draft.layouts.some((layout) => {
      return layout.id === action.layoutId;
    });
    if (!isKnown) {
      return state;
    }
    const readLayoutIds = state.readLayoutIds.includes(action.layoutId)
      ? state.readLayoutIds
      : [...state.readLayoutIds, action.layoutId];
    return {
      ...state,
      draft: applyLayoutValues(state.draft, action),
      readLayoutIds,
    };
  },
  fill_set: (state, action) => {
    return _withDraft({ state, draft: setFill(state.draft, action) });
  },
  suggestion_accepted: (state, action) => {
    return _withDraft({
      state,
      draft: updateMappings(
        state.draft,
        action.layoutId,
        (mapping, columnId) => {
          return columnId === action.columnId && mapping.status === "suggested"
            ? { ...mapping, status: "confirmed" }
            : mapping;
        },
      ),
    });
  },
  suggestion_rejected: (state, action) => {
    return _withDraft({
      state,
      draft: updateMappings(
        state.draft,
        action.layoutId,
        (mapping, columnId) => {
          return columnId === action.columnId && mapping.status === "suggested"
            ? undefined
            : mapping;
        },
      ),
    });
  },
  suggestions_accepted: (state, action) => {
    return _withDraft({
      state,
      draft: updateMappings(state.draft, action.layoutId, (mapping) => {
        return { ...mapping, status: "confirmed" };
      }),
    });
  },
  layout_confirmed: (state, action) => {
    return _withDraft({
      state,
      draft: confirmLayout(state.draft, action.layoutId),
    });
  },
  layout_skipped: (state, action) => {
    return _withDraft({
      state,
      draft: skipLayout(state.draft, action.layoutId),
    });
  },
  layout_reopened: (state, action) => {
    return _withDraft({
      state,
      draft: reopenLayout(state.draft, action.layoutId),
    });
  },
  column_added: (state, action) => {
    return _withDraft({ state, draft: addColumn(state.draft, action) });
  },
  column_changed: (state, action) => {
    const columnBefore = state.draft.columns.find((column) => {
      return column.id === action.columnId;
    });
    const draft = changeColumn(state.draft, action);
    const columnAfter = draft.columns.find((column) => {
      return column.id === action.columnId;
    });
    // A new entry means new code lists to choose, so every layout is read
    // again.
    return columnBefore?.entryId === columnAfter?.entryId
      ? _withDraft({ state, draft })
      : { ...state, draft, readLayoutIds: [] };
  },
  column_removed: (state, action) => {
    return _withDraft({
      state,
      draft: removeColumn(state.draft, action.columnId),
    });
  },
  settings_changed: (state, action) => {
    return _withDraft({ state, draft: changeSettings(state.draft, action) });
  },
  saved: (state, action) => {
    // Preserve edits made during the save on layouts the user can still see.
    const hiddenLayoutIds = new Set(action.hiddenLayoutIds);
    const savedDraft = _omitHiddenLayouts({
      draft: action.draft,
      hiddenLayoutIds,
    });
    const draft = CrosswalkDraft.isSameContent(state.draft, action.draft)
      ? savedDraft
      : _omitHiddenLayouts({
          draft: {
            ...state.draft,
            isSaved: true,
            hiddenLayoutCount: action.draft.hiddenLayoutCount,
          },
          hiddenLayoutIds,
        });
    return { ..._withDraft({ state, draft }), savedDraft };
  },
  meaning_matches_found: (state, action) => {
    return _withDraft({
      state,
      draft: applyMeaningMatches(state.draft, action),
    });
  },
};

/**
 * Applies one user action, or one loading result, to the crosswalk view's
 * state. Mints ids for the layouts, columns, and mappings it creates, so
 * `useCrosswalkFlow` runs it once per action rather than through
 * `useReducer`.
 */
export function crosswalkReducer(
  state: CrosswalkState,
  action: CrosswalkAction,
): CrosswalkState {
  const handler = HANDLERS[action.type] as (
    state: CrosswalkState,
    action: CrosswalkAction,
  ) => CrosswalkState;
  return handler(state, action);
}
