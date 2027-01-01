import { uuid } from "$/lib/uuid";
import { CrosswalkLayout } from "$/models/crosswalks/CrosswalkLayout/CrosswalkLayout";
import { CrosswalkDraft } from "@/lib/crosswalks/CrosswalkDraft/CrosswalkDraft";
import {
  addColumn,
  changeColumn,
  changeSettings,
  confirmLayout,
  removeColumn,
  reopenLayout,
  setFill,
  skipLayout,
  updateMappings,
} from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkMappingAndColumnActionHelpers";
import {
  deriveColumnDataType,
  prefillLayoutByNameAndType,
} from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/prefillCrosswalkLayout";
import type { CrosswalkColumn } from "$/models/crosswalks/CrosswalkColumn/CrosswalkColumn";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  CrosswalkContext,
  ReferenceColumnBinding,
} from "@/views/DataManagerApp/CrosswalkView/crosswalkReducer/crosswalkReducer.types";

export {
  addColumn,
  changeColumn,
  changeSettings,
  confirmLayout,
  removeColumn,
  reopenLayout,
  setFill,
  skipLayout,
  updateMappings,
};

function _nameOf(context: CrosswalkContext): (datasetId: string) => string {
  return (datasetId) => {
    return context.datasetsById.get(datasetId)?.name ?? "";
  };
}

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

function _createLayout(group: CrosswalkLayout.Group): CrosswalkDraft.Layout {
  return {
    id: uuid<CrosswalkLayout.Id>(),
    key: group.key,
    signature: group.signature,
    columnNames: group.columnNames,
    isReference: false,
    status: "to_do",
    datasetIds: group.datasetIds,
  };
}

/** Joins each group to the layout with its key, or makes it a new layout. */
function _mergeGroups({
  layouts,
  groups,
  context,
}: Readonly<{
  layouts: readonly CrosswalkDraft.Layout[];
  groups: readonly CrosswalkLayout.Group[];
  context: CrosswalkContext;
}>): {
  layouts: CrosswalkDraft.Layout[];
  createdLayoutIds: CrosswalkLayout.Id[];
} {
  const existingKeys = new Set(
    layouts.map((layout) => {
      return layout.key;
    }),
  );
  const grownLayouts = layouts.map((layout) => {
    const group = groups.find((candidate) => {
      return candidate.key === layout.key;
    });
    return group
      ? {
          ...layout,
          datasetIds: CrosswalkDraft.sortDatasetIdsByName(
            [...layout.datasetIds, ...group.datasetIds],
            _nameOf(context),
          ),
        }
      : layout;
  });
  const createdLayouts = groups
    .filter((group) => {
      return !existingKeys.has(group.key);
    })
    .map(_createLayout);
  return {
    layouts: [...grownLayouts, ...createdLayouts],
    createdLayoutIds: createdLayouts.map((layout) => {
      return layout.id;
    }),
  };
}

/**
 * Marks the layout that covers the others best as the reference, unless
 * the crosswalk has one already, seen or hidden.
 */
export function ensureReference(draft: CrosswalkDraft.T): CrosswalkDraft.T {
  if (
    draft.layouts.length === 0 ||
    draft.hiddenLayoutCount === undefined ||
    CrosswalkDraft.getReferenceLayout(draft) ||
    CrosswalkDraft.hasHiddenReference(draft)
  ) {
    return draft;
  }
  const referenceKey = CrosswalkLayout.chooseReferenceLayout(
    draft.layouts.map((layout) => {
      return {
        key: layout.key,
        signature: layout.signature,
        columnNames: [...layout.columnNames],
        datasetIds: [...layout.datasetIds],
      };
    }),
  );
  return {
    ...draft,
    layouts: draft.layouts.map((layout) => {
      return layout.key === referenceKey
        ? { ...layout, isReference: true, status: "mapped" as const }
        : layout;
    }),
  };
}

/**
 * Adds datasets the draft does not hold yet. Each joins the layout with its
 * key or forms a new one; the first time, a reference is chosen. Once
 * columns exist, every new layout is prefilled by name and type. A dataset
 * with no columns is left out: a layout needs at least one column name.
 */
export function addDatasets(
  draft: CrosswalkDraft.T,
  datasetIds: readonly Dataset.Id[],
  context: CrosswalkContext,
): CrosswalkDraft.T {
  const knownDatasetIds = new Set<string>(CrosswalkDraft.getDatasetIds(draft));
  const addedDatasets = [...new Set(datasetIds)].flatMap((datasetId) => {
    const dataset = knownDatasetIds.has(datasetId)
      ? undefined
      : context.datasetsById.get(datasetId);
    return dataset && dataset.columns.length > 0 ? [dataset] : [];
  });
  if (addedDatasets.length === 0) {
    return draft;
  }
  const mergedGroups = _mergeGroups({
    layouts: draft.layouts,
    groups: CrosswalkLayout.groupDatasetsByLayout(addedDatasets),
    context,
  });
  const withReference = ensureReference({
    ...draft,
    layouts: mergedGroups.layouts,
  });
  const prefilledDraft = mergedGroups.createdLayoutIds.reduce(
    (draftSoFar, layoutId) => {
      const layout = draftSoFar.layouts.find((candidate) => {
        return candidate.id === layoutId;
      });
      return layout && !layout.isReference
        ? prefillLayoutByNameAndType(draftSoFar, layout, context)
        : draftSoFar;
    },
    withReference,
  );
  return {
    ...prefilledDraft,
    layouts: CrosswalkDraft.sortLayouts(
      prefilledDraft.layouts,
      _nameOf(context),
    ),
  };
}

/**
 * Removes a dataset. A layout left with no dataset goes with its mappings,
 * except the reference, which stays so its columns keep their meaning.
 */
export function removeDataset(
  draft: CrosswalkDraft.T,
  datasetId: Dataset.Id,
): CrosswalkDraft.T {
  const layout = draft.layouts.find((candidate) => {
    return candidate.datasetIds.includes(datasetId);
  });
  if (!layout) {
    return draft;
  }
  const remainingDatasetIds = layout.datasetIds.filter((id) => {
    return id !== datasetId;
  });
  if (remainingDatasetIds.length === 0 && !layout.isReference) {
    return {
      ...draft,
      layouts: draft.layouts.filter((candidate) => {
        return candidate.id !== layout.id;
      }),
      mappings: _omitKey({ record: draft.mappings, key: layout.id }),
    };
  }
  return {
    ...draft,
    layouts: draft.layouts.map((candidate) => {
      return candidate.id === layout.id
        ? { ...candidate, datasetIds: remainingDatasetIds }
        : candidate;
    }),
  };
}

/**
 * Makes another layout the reference, first in the list, and clears every
 * column and mapping so the next Next seeds them again. Every other layout
 * that is not skipped goes back to to do. The reducer checks
 * `canChangeReference` before calling this.
 */
export function chooseReference(
  draft: CrosswalkDraft.T,
  layoutId: CrosswalkLayout.Id,
): CrosswalkDraft.T {
  const newReferenceLayout = draft.layouts.find((layout) => {
    return layout.id === layoutId;
  });
  if (!newReferenceLayout || newReferenceLayout.isReference) {
    return draft;
  }
  const otherLayouts = draft.layouts
    .filter((layout) => {
      return layout.id !== layoutId;
    })
    .map((layout) => {
      return {
        ...layout,
        isReference: false,
        status:
          layout.status === "skipped"
            ? ("skipped" as const)
            : ("to_do" as const),
      };
    });
  return {
    ...draft,
    layouts: [
      { ...newReferenceLayout, isReference: true, status: "mapped" },
      ...otherLayouts,
    ],
    columns: [],
    mappings: {},
  };
}

function _identityMapping({
  column,
  sourceColumnName,
  binding,
}: Readonly<{
  column: CrosswalkDraft.Column;
  sourceColumnName: string;
  binding: ReferenceColumnBinding | undefined;
}>): CrosswalkDraft.Mapping {
  const isGoverned = column.entryId !== undefined;
  const isListPending = isGoverned && binding?.codeListId === undefined;
  return {
    id: uuid<CrosswalkMapping.Id>(),
    fill: {
      kind: "column",
      sourceColumn: sourceColumnName,
      convert: undefined,
      codeListId: isGoverned ? binding?.codeListId : undefined,
      holdsLabels: isGoverned ? (binding?.holdsLabels ?? false) : false,
    },
    status: "confirmed",
    confidence: undefined,
    // A governed column whose list the reference does not name yet is marked
    // as matched, not chosen, so reading its values picks the list that fits
    // them. Any other fill with no reason is one the user chose.
    reason: isListPending ? "name_and_type" : undefined,
  };
}

function _createSeededColumns({
  dataset,
  bindingsByColumnName,
  codesOutputAs,
  context,
}: Readonly<{
  dataset: CrosswalkLayout.Dataset;
  bindingsByColumnName: ReadonlyMap<string, ReferenceColumnBinding>;
  codesOutputAs: CrosswalkDraft.T["codesOutputAs"];
  context: CrosswalkContext;
}>): CrosswalkDraft.Column[] {
  return dataset.columns.map((sourceColumn, position) => {
    const binding = bindingsByColumnName.get(sourceColumn.name);
    const entryId =
      binding && context.entriesById.has(binding.entryId)
        ? binding.entryId
        : undefined;
    const dataType = deriveColumnDataType({
      dataType: sourceColumn.dataType,
      entryId,
      codesOutputAs,
      context,
    });
    const id = uuid<CrosswalkColumn.Id>();
    return { id, name: sourceColumn.name.trim(), position, dataType, entryId };
  });
}

/**
 * Makes the combined dataset's columns from the reference dataset's, in its
 * column order, governed where the reference binds a known entry. A column
 * is named without its header's edge spaces, as it is saved, while its fill
 * reads the source column exactly as the dataset spells it. The
 * reference layout fills each from itself, confirmed; every other layout is
 * prefilled by name and type. Does nothing once columns exist.
 */
export function seedColumns(
  draft: CrosswalkDraft.T,
  bindingsByColumnName: ReadonlyMap<string, ReferenceColumnBinding>,
  context: CrosswalkContext,
): CrosswalkDraft.T {
  const reference = CrosswalkDraft.getReferenceLayout(draft);
  const firstId = reference?.datasetIds[0];
  const dataset = firstId ? context.datasetsById.get(firstId) : undefined;
  if (draft.columns.length > 0 || !reference || !dataset) {
    return draft;
  }
  const columns = _createSeededColumns({
    dataset,
    bindingsByColumnName,
    codesOutputAs: draft.codesOutputAs,
    context,
  });
  const referenceMappings = Object.fromEntries(
    columns.map((column, position) => {
      const sourceName = dataset.columns[position]?.name ?? column.name;
      return [
        column.id,
        _identityMapping({
          column,
          sourceColumnName: sourceName,
          binding: bindingsByColumnName.get(sourceName),
        }),
      ];
    }),
  );
  const seededDraft: CrosswalkDraft.T = {
    ...draft,
    columns,
    mappings: { [reference.id]: referenceMappings },
  };
  return seededDraft.layouts.reduce((draftSoFar, layout) => {
    return layout.isReference
      ? draftSoFar
      : prefillLayoutByNameAndType(draftSoFar, layout, context);
  }, seededDraft);
}
