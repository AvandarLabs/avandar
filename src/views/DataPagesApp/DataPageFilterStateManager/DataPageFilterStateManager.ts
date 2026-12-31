import { createAppStateManager } from "@/lib/utils/state/createAppStateManager/createAppStateManager";

/**
 * Value a viewer chose for a filter. Single-select stores a single primitive;
 * multi-select stores an array. `undefined` means the viewer has not picked
 * anything yet (the filter is inactive).
 */
export type DataPageFilterValue =
  | string
  | number
  | boolean
  | ReadonlyArray<string | number>
  | undefined;

/** Public type for data page filter record. */
export type DataPageFilterRecord = {
  /**
   * The filter id. Matches the FilterPBlock's `filterId` prop. DataViz blocks
   * subscribe to filters by id.
   */
  filterId: string;
  /** SQL column the filter targets. Used to amend WHERE clauses. */
  columnName: string;
  /** Display label shown to viewers. */
  label: string;
  /** Operator the filter applies. */
  operator: "equals" | "in" | "contains";
  /** Current viewer-selected value. */
  value: DataPageFilterValue;
};

/** Public type for data page filter app state. */
export type DataPageFilterAppState = {
  filtersById: Readonly<Record<string, DataPageFilterRecord>>;
};

const INITIAL_STATE: DataPageFilterAppState = {
  filtersById: {},
};

/**
 * Holds the viewer-editable filter state for a single data page render.
 * Mounted by `DataPageEditorView` and `DataPageViewerView` so both the
 * editor preview and the public viewer share the same filter semantics.
 */
export const DataPageFilterStateManager = createAppStateManager({
  name: "DataPageFilter",
  initialState: INITIAL_STATE,
  actions: {
    /** Register a filter on mount of its FilterPBlock. */
    registerFilter: (
      state: DataPageFilterAppState,
      filter: DataPageFilterRecord,
    ): DataPageFilterAppState => {
      const existing = state.filtersById[filter.filterId];
      // Preserve viewer-selected value across re-mounts so the UI doesn't
      // forget what the viewer picked when Puck re-renders the block.
      const merged: DataPageFilterRecord = {
        ...filter,
        value: existing?.value ?? filter.value,
      };
      return {
        ...state,
        filtersById: { ...state.filtersById, [filter.filterId]: merged },
      };
    },
    /** Unregister a filter on unmount (block deleted, etc.). */
    unregisterFilter: (
      state: DataPageFilterAppState,
      filterId: string,
    ): DataPageFilterAppState => {
      if (!state.filtersById[filterId]) {
        return state;
      }
      const { [filterId]: _removed, ...rest } = state.filtersById;
      return { ...state, filtersById: rest };
    },
    /** Update a filter's selected value. */
    setFilterValue: (
      state: DataPageFilterAppState,
      payload: { filterId: string; value: DataPageFilterValue },
    ): DataPageFilterAppState => {
      const existing = state.filtersById[payload.filterId];
      if (!existing) {
        return state;
      }
      return {
        ...state,
        filtersById: {
          ...state.filtersById,
          [payload.filterId]: { ...existing, value: payload.value },
        },
      };
    },
  },
});
