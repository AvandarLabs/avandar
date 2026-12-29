import { valNotEq } from "@avandar/utils";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type {
  ApplyDictionariesAction,
  ApplyDictionariesState,
  ApplyStep,
  ColumnPick,
  SaveTarget,
  ValueResolution,
} from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer.types";

export type {
  ApplyDictionariesAction,
  ApplyDictionariesState,
  ApplyStep,
  ColumnPick,
  SaveTarget,
  ValueResolution,
};

/** The state before the columns are matched. */
export function makeInitialApplyState(): ApplyDictionariesState {
  return {
    step: "match",
    dictionaryIds: undefined,
    picks: {},
    selectedColumnId: undefined,
    isShowingUnmatched: false,
    defaultMode: "reference",
    resolutions: {},
    saveTarget: undefined,
    linkedDatasetName: undefined,
    hasConfirmedWorkspaceChange: false,
    isPreviewOpen: false,
  };
}

/**
 * The key a value's resolution is stored under: lowercased, with leading
 * and trailing spaces removed (spaces only, as DuckDB's `trim` does, so the
 * key agrees with the conversion's SQL). It only keys the reducer's map;
 * every comparison against data happens in SQL.
 */
export function toValueKey(value: string): string {
  return trimSpaces(value).toLowerCase();
}

/**
 * `text` without leading and trailing spaces. Only spaces, as DuckDB's
 * `trim` does, so text the apply flow sends agrees with the conversion's SQL.
 */
export function trimSpaces(text: string): string {
  return text.replace(/^ +| +$/g, "");
}

/** Whether two picks name the same entry of the same dictionary. */
export function isSamePick(
  pickA: Readonly<ColumnPick> | undefined,
  pickB: Readonly<ColumnPick> | undefined,
): boolean {
  return (
    pickA !== undefined &&
    pickB !== undefined &&
    pickA.dictionaryId === pickB.dictionaryId &&
    pickA.entryId === pickB.entryId
  );
}

/** A new pick in the default mode; a pick of the same entry stays as is. */
function _settlePick({
  state,
  columnId,
  pick,
}: {
  state: ApplyDictionariesState;
  columnId: DatasetColumn.Id;
  pick: ColumnPick;
}): ColumnPick {
  const current = state.picks[columnId];
  if (current && isSamePick(current, pick)) {
    return current;
  }
  return {
    ...pick,
    mode: pick.codeListId ? state.defaultMode : "reference",
    keepsOriginal: false,
  };
}

function _withoutKey<Value>({
  record,
  key,
}: {
  record: Readonly<Record<string, Value>>;
  key: string;
}): Record<string, Value> {
  const { [key]: _removed, ...rest } = record;
  return rest;
}

function _withPick({
  state,
  columnId,
  pick,
}: {
  state: ApplyDictionariesState;
  columnId: DatasetColumn.Id;
  pick: ColumnPick | undefined;
}): ApplyDictionariesState {
  const settled = pick ? _settlePick({ state, columnId, pick }) : undefined;
  const picks = _withoutKey({ record: state.picks, key: columnId });
  const isSameEntry = isSamePick(state.picks[columnId], settled);
  return {
    ...state,
    selectedColumnId: columnId,
    picks: settled ? { ...picks, [columnId]: settled } : picks,
    // A different entry or list gives the values a different meaning.
    resolutions: isSameEntry
      ? state.resolutions
      : _withoutKey({ record: state.resolutions, key: columnId }),
  };
}

/** Updates one column's pick, if it has one. */
function _updatePick({
  state,
  columnId,
  update,
}: {
  state: ApplyDictionariesState;
  columnId: DatasetColumn.Id;
  update: (pick: ColumnPick) => ColumnPick;
}): ApplyDictionariesState {
  const pick = state.picks[columnId];
  return pick
    ? { ...state, picks: { ...state.picks, [columnId]: update(pick) } }
    : state;
}

/** A pick in `mode`. Only a pick with a code list can convert. */
function _inMode({
  pick,
  mode,
}: {
  pick: ColumnPick;
  mode: DictionaryBinding.Mode;
}): ColumnPick {
  const nextMode = pick.codeListId ? mode : "reference";
  return {
    ...pick,
    mode: nextMode,
    keepsOriginal: nextMode === "convert" && pick.keepsOriginal,
  };
}

/**
 * Puts each of `columnIds` that has a pick in `mode`. A column whose mode
 * changes forgets its resolutions, which were chosen for the other mode.
 */
function _withModes({
  state,
  columnIds,
  mode,
}: {
  state: ApplyDictionariesState;
  columnIds: readonly string[];
  mode: DictionaryBinding.Mode;
}): ApplyDictionariesState {
  return columnIds.reduce((current, columnId) => {
    const pick = current.picks[columnId];
    if (!pick) {
      return current;
    }
    const updated = _inMode({ pick, mode });
    return {
      ...current,
      picks: { ...current.picks, [columnId]: updated },
      resolutions:
        updated.mode === pick.mode
          ? current.resolutions
          : _withoutKey({ record: current.resolutions, key: columnId }),
    };
  }, state);
}

function _withAllModes({
  state,
  mode,
}: {
  state: ApplyDictionariesState;
  mode: DictionaryBinding.Mode;
}): ApplyDictionariesState {
  const updated = _withModes({
    state,
    columnIds: Object.keys(state.picks),
    mode,
  });
  return { ...updated, defaultMode: mode };
}

function _withDirection({
  state,
  columnId,
  direction,
}: {
  state: ApplyDictionariesState;
  columnId: DatasetColumn.Id;
  direction: DictionaryBinding.Direction;
}): ApplyDictionariesState {
  const updated = _updatePick({
    state,
    columnId,
    update: (pick) => {
      return { ...pick, direction, isDirectionFromData: false };
    },
  });
  return {
    ...updated,
    resolutions: _withoutKey({ record: state.resolutions, key: columnId }),
  };
}

function _withResolution(
  state: ApplyDictionariesState,
  action: Extract<ApplyDictionariesAction, { type: "resolve_value" }>,
): ApplyDictionariesState {
  const current = state.resolutions[action.columnId] ?? {};
  return {
    ...state,
    resolutions: {
      ...state.resolutions,
      [action.columnId]: { ...current, [action.valueKey]: action.resolution },
    },
  };
}

/**
 * Stops using a dictionary: drops its picks and the resolutions of every
 * column it was picked for, which were chosen for its code lists.
 */
function _withoutDictionary({
  state,
  dictionaryId,
}: {
  state: ApplyDictionariesState;
  dictionaryId: DataDictionary.Id;
}): ApplyDictionariesState {
  const droppedColumnIds = new Set(
    Object.keys(state.picks).filter((columnId) => {
      return state.picks[columnId]?.dictionaryId === dictionaryId;
    }),
  );
  const isKept = ([columnId]: readonly [string, unknown]): boolean => {
    return !droppedColumnIds.has(columnId);
  };
  const picks = Object.fromEntries(Object.entries(state.picks).filter(isKept));
  const resolutions = Object.fromEntries(
    Object.entries(state.resolutions).filter(isKept),
  );
  const dictionaryIds = (state.dictionaryIds ?? []).filter(
    valNotEq(dictionaryId),
  );
  return { ...state, dictionaryIds, picks, resolutions };
}

function _withDictionary(
  state: ApplyDictionariesState,
  action: Extract<ApplyDictionariesAction, { type: "add_dictionary" }>,
): ApplyDictionariesState {
  const dictionaryIds = state.dictionaryIds ?? [];
  if (dictionaryIds.includes(action.dictionaryId)) {
    return state;
  }
  const added = Object.fromEntries(
    Object.entries(action.picks).map(([columnId, pick]) => {
      return [columnId, _inMode({ pick, mode: state.defaultMode })] as const;
    }),
  );
  return {
    ...state,
    dictionaryIds: [...dictionaryIds, action.dictionaryId],
    // A column the user already picked keeps its pick.
    picks: { ...added, ...state.picks },
  };
}

function _withMatches(
  state: ApplyDictionariesState,
  action: Extract<ApplyDictionariesAction, { type: "matches_ready" }>,
): ApplyDictionariesState {
  if (state.dictionaryIds !== undefined) {
    return state;
  }
  const { type: _type, ...ready } = action;
  return { ...state, ...ready };
}

type Handlers = {
  [Type in ApplyDictionariesAction["type"]]: (
    state: ApplyDictionariesState,
    action: Extract<ApplyDictionariesAction, { type: Type }>,
  ) => ApplyDictionariesState;
};

const HANDLERS: Handlers = {
  matches_ready: _withMatches,
  toggle_pick: (state, action) => {
    const isPicked = isSamePick(state.picks[action.columnId], action.pick);
    return _withPick({
      state,
      columnId: action.columnId,
      pick: isPicked ? undefined : action.pick,
    });
  },
  set_pick: (state, action) => {
    return _withPick({ state, columnId: action.columnId, pick: action.pick });
  },
  select_column: (state, action) => {
    return { ...state, selectedColumnId: action.columnId };
  },
  add_dictionary: _withDictionary,
  remove_dictionary: (state, action) => {
    return _withoutDictionary({ state, dictionaryId: action.dictionaryId });
  },
  toggle_unmatched: (state) => {
    return { ...state, isShowingUnmatched: !state.isShowingUnmatched };
  },
  go_to_step: (state, action) => {
    return { ...state, step: action.step };
  },
  set_mode: (state, action) => {
    return _withModes({
      state,
      columnIds: [action.columnId],
      mode: action.mode,
    });
  },
  set_all_modes: (state, action) => {
    return _withAllModes({ state, mode: action.mode });
  },
  set_direction: (state, action) => {
    return _withDirection({
      state,
      columnId: action.columnId,
      direction: action.direction,
    });
  },
  set_keeps_original: (state, action) => {
    return _updatePick({
      state,
      columnId: action.columnId,
      update: (pick) => {
        return {
          ...pick,
          keepsOriginal: pick.mode === "convert" && action.keepsOriginal,
        };
      },
    });
  },
  resolve_value: _withResolution,
  set_save_target: (state, action) => {
    return {
      ...state,
      saveTarget: action.saveTarget,
      hasConfirmedWorkspaceChange: false,
    };
  },
  set_linked_name: (state, action) => {
    return { ...state, linkedDatasetName: action.name };
  },
  set_workspace_change_confirmed: (state, action) => {
    return { ...state, hasConfirmedWorkspaceChange: action.isConfirmed };
  },
  set_preview_open: (state, action) => {
    return { ...state, isPreviewOpen: action.isOpen };
  },
};

/**
 * The apply flow's reducer: the dictionaries in use, each column's pick and
 * how it is applied, how unmatched values are resolved, where conversions
 * are saved, and the step. Used by the apply view.
 */
export function applyDictionariesReducer(
  state: ApplyDictionariesState,
  action: ApplyDictionariesAction,
): ApplyDictionariesState {
  const handle = HANDLERS[action.type] as (
    state: ApplyDictionariesState,
    action: ApplyDictionariesAction,
  ) => ApplyDictionariesState;
  return handle(state, action);
}
