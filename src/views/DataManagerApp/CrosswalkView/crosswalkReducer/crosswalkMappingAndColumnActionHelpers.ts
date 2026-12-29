import { uuid } from "$/lib/uuid";
import {
  deriveColumnDataType,
  getRefreshedStatus,
  refreshStatuses,
  withLayoutMappings,
} from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkLayoutHelpers";
import type { CrosswalkColumn } from "$/models/crosswalks/CrosswalkColumn/CrosswalkColumn";
import type { CrosswalkLayout } from "$/models/crosswalks/CrosswalkLayout/CrosswalkLayout";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import type { LayoutMappings } from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkLayoutHelpers";
import type { CrosswalkAction } from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";

type ActionOf<Type extends CrosswalkAction["type"]> = Extract<
  CrosswalkAction,
  { type: Type }
>;

function _omitKey<Value>({
  record,
  key,
}: Readonly<{
  record: Readonly<Record<string, Value>>;
  key: string;
}>): Record<string, Value> {
  return Object.fromEntries(
    Object.entries(record).filter(([candidate]) => {
      return candidate !== key;
    }),
  );
}

function _hasLayoutAndColumn({
  draft,
  layoutId,
  columnId,
}: Readonly<{
  draft: CrosswalkDraft.T;
  layoutId: string;
  columnId: string;
}>): boolean {
  return (
    draft.layouts.some((layout) => {
      return layout.id === layoutId;
    }) &&
    draft.columns.some((column) => {
      return column.id === columnId;
    })
  );
}

/** Stores a fill the user chose: confirmed, with no reason or confidence. */
export function setFill(
  draft: CrosswalkDraft.T,
  action: ActionOf<"fill_set">,
): CrosswalkDraft.T {
  if (
    !_hasLayoutAndColumn({
      draft,
      layoutId: action.layoutId,
      columnId: action.columnId,
    })
  ) {
    return draft;
  }
  const currentMappings = draft.mappings[action.layoutId] ?? {};
  const mapping: CrosswalkDraft.Mapping = {
    id: currentMappings[action.columnId]?.id ?? uuid<CrosswalkMapping.Id>(),
    fill: action.fill,
    status: "confirmed",
    confidence: undefined,
    reason: undefined,
  };
  return withLayoutMappings(draft, action.layoutId, {
    ...currentMappings,
    [action.columnId]: mapping,
  });
}

/**
 * Rewrites one layout's mappings: `update` returns the mapping to keep, or
 * undefined to drop it. The layout's status is refreshed after.
 */
export function updateMappings(
  draft: CrosswalkDraft.T,
  layoutId: string,
  update: (
    mapping: CrosswalkDraft.Mapping,
    columnId: string,
  ) => CrosswalkDraft.Mapping | undefined,
): CrosswalkDraft.T {
  const currentMappings = draft.mappings[layoutId];
  if (!currentMappings) {
    return draft;
  }
  const nextMappingEntries = Object.entries(currentMappings).flatMap(
    ([columnId, mapping]) => {
      const updated = update(mapping, columnId);
      return updated ? [[columnId, updated] as const] : [];
    },
  );
  return withLayoutMappings(
    draft,
    layoutId,
    Object.fromEntries(nextMappingEntries),
  );
}

function _setLayoutStatus({
  draft,
  layoutId,
  toStatus,
}: Readonly<{
  draft: CrosswalkDraft.T;
  layoutId: string;
  toStatus: (layout: CrosswalkDraft.Layout) => CrosswalkLayout.Status;
}>): CrosswalkDraft.T {
  return {
    ...draft,
    layouts: draft.layouts.map((layout) => {
      return layout.id === layoutId && !layout.isReference
        ? { ...layout, status: toStatus(layout) }
        : layout;
    }),
  };
}

/**
 * Confirms every fill of a layout, leaves every other column empty, and marks
 * it mapped.
 */
export function confirmLayout(
  draft: CrosswalkDraft.T,
  layoutId: CrosswalkLayout.Id,
): CrosswalkDraft.T {
  const layout = draft.layouts.find((candidate) => {
    return candidate.id === layoutId;
  });
  if (!layout || layout.isReference) {
    return draft;
  }
  const currentMappings = draft.mappings[layoutId] ?? {};
  const mappings: LayoutMappings = Object.fromEntries(
    draft.columns.map((column) => {
      const existing = currentMappings[column.id];
      const mapping: CrosswalkDraft.Mapping = existing
        ? { ...existing, status: "confirmed" }
        : {
            id: uuid<CrosswalkMapping.Id>(),
            fill: { kind: "empty" },
            status: "confirmed",
            confidence: undefined,
            reason: undefined,
          };
      return [column.id, mapping];
    }),
  );
  const withMappings = {
    ...draft,
    mappings: { ...draft.mappings, [layoutId]: mappings },
  };
  return _setLayoutStatus({
    draft: withMappings,
    layoutId,
    toStatus: () => {
      return "mapped";
    },
  });
}

/** Skips a layout: its datasets are left out of the combined dataset. */
export function skipLayout(
  draft: CrosswalkDraft.T,
  layoutId: CrosswalkLayout.Id,
): CrosswalkDraft.T {
  return _setLayoutStatus({
    draft,
    layoutId,
    toStatus: () => {
      return "skipped";
    },
  });
}

/** Brings a skipped layout back, with the status its fills give. */
export function reopenLayout(
  draft: CrosswalkDraft.T,
  layoutId: CrosswalkLayout.Id,
): CrosswalkDraft.T {
  return _setLayoutStatus({
    draft,
    layoutId,
    toStatus: (layout) => {
      return layout.status === "skipped"
        ? getRefreshedStatus({ ...layout, status: "to_do" }, draft)
        : layout.status;
    },
  });
}

/** Appends a column with no fills anywhere. */
export function addColumn(
  draft: CrosswalkDraft.T,
  action: ActionOf<"column_added">,
): CrosswalkDraft.T {
  const isTaken = draft.columns.some((column) => {
    return column.id === action.columnId;
  });
  if (isTaken) {
    return draft;
  }
  const column: CrosswalkDraft.Column = {
    id: action.columnId,
    name: action.name.trim(),
    position: draft.columns.length,
    dataType: action.dataType,
    entryId: undefined,
  };
  return refreshStatuses({ ...draft, columns: [...draft.columns, column] });
}

/** Removes a column and its fills when every layout is visible. */
export function removeColumn(
  draft: CrosswalkDraft.T,
  columnId: CrosswalkColumn.Id,
): CrosswalkDraft.T {
  if (
    draft.hiddenLayoutCount !== 0 ||
    !draft.columns.some((column) => {
      return column.id === columnId;
    })
  ) {
    return draft;
  }
  const columns = draft.columns
    .filter((column) => {
      return column.id !== columnId;
    })
    .map((column, position) => {
      return { ...column, position };
    });
  const mappings = Object.fromEntries(
    Object.entries(draft.mappings).map(([layoutId, layoutMappings]) => {
      return [layoutId, _omitKey({ record: layoutMappings, key: columnId })];
    }),
  );
  return refreshStatuses({ ...draft, columns, mappings });
}

/**
 * Every `column` fill of one column, without a code list. When the column is
 * governed by an entry, each such fill is marked as matched, not chosen, so
 * reading its values picks the list that fits them.
 */
function _clearCodeLists({
  mappings,
  columnId,
  isGoverned,
}: Readonly<{
  mappings: CrosswalkDraft.T["mappings"];
  columnId: string;
  isGoverned: boolean;
}>): CrosswalkDraft.T["mappings"] {
  return Object.fromEntries(
    Object.entries(mappings).map(([layoutId, layoutMappings]) => {
      const mapping = layoutMappings[columnId];
      if (!mapping || mapping.fill.kind !== "column") {
        return [layoutId, layoutMappings];
      }
      const fill = {
        ...mapping.fill,
        codeListId: undefined,
        holdsLabels: false,
      };
      const reason = isGoverned ? "name_and_type" : mapping.reason;
      return [
        layoutId,
        { ...layoutMappings, [columnId]: { ...mapping, fill, reason } },
      ];
    }),
  );
}

/**
 * Renames a column, changes its type, or changes its dictionary entry. A
 * governed column's type follows its entry. A changed entry clears every
 * fill's code list for that column, since the old list belongs to another
 * entry; the next `values_read` picks one again.
 */
export function changeColumn(
  draft: CrosswalkDraft.T,
  action: ActionOf<"column_changed">,
): CrosswalkDraft.T {
  const column = draft.columns.find((candidate) => {
    return candidate.id === action.columnId;
  });
  if (!column) {
    return draft;
  }
  const { changes } = action;
  const entryId =
    changes.entryId === undefined
      ? column.entryId
      : (changes.entryId ?? undefined);
  const nextColumn = {
    ...column,
    name: changes.name?.trim() ?? column.name,
    entryId,
    dataType: deriveColumnDataType({
      dataType: changes.dataType ?? column.dataType,
      entryId,
      codesOutputAs: draft.codesOutputAs,
      context: action.context,
    }),
  };
  return {
    ...draft,
    columns: draft.columns.map((candidate) => {
      return candidate.id === column.id ? nextColumn : candidate;
    }),
    mappings:
      entryId === column.entryId
        ? draft.mappings
        : _clearCodeLists({
            mappings: draft.mappings,
            columnId: column.id,
            isGoverned: entryId !== undefined,
          }),
  };
}

/** Changes how codes come out and whether the source column is added. */
export function changeSettings(
  draft: CrosswalkDraft.T,
  action: ActionOf<"settings_changed">,
): CrosswalkDraft.T {
  const codesOutputAs = action.changes.codesOutputAs ?? draft.codesOutputAs;
  return {
    ...draft,
    codesOutputAs,
    addsSourceColumn: action.changes.addsSourceColumn ?? draft.addsSourceColumn,
    columns: draft.columns.map((column) => {
      return {
        ...column,
        dataType: deriveColumnDataType({
          dataType: column.dataType,
          entryId: column.entryId,
          codesOutputAs,
          context: action.context,
        }),
      };
    }),
  };
}
