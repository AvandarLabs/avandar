import { omit } from "@avandar/utils";
import type {
  ChatCaseBucketGrain,
  ChatCaseValueShape,
  ChatProposedCaseAttribute,
  ChatProposedCaseType,
} from "$/types/chat.types";

/** A column the card maps onto a contributing dataset. */
export type CaseTypeDraftSourceColumn = Readonly<{
  datasetId: string;
  columnId: string;
  name: string;
}>;

/** Maps a single attribute in `draft` matching `columnId`. */
export function mapDraftAttribute(
  draft: ChatProposedCaseType,
  columnId: string,
  update: (attribute: ChatProposedCaseAttribute) => ChatProposedCaseAttribute,
): ChatProposedCaseType {
  return {
    ...draft,
    attributes: draft.attributes.map((attribute) => {
      return attribute.columnId === columnId ? update(attribute) : attribute;
    }),
  };
}

/**
 * Forces a column into the mapped set as one value. A join key is what
 * matches its dataset's rows to a case, and the label names the case, so
 * neither can point at an excluded column or at one that keeps more than
 * one value.
 */
export function withKeyOrLabelColumn(
  draft: ChatProposedCaseType,
  columnId: string,
): ChatProposedCaseType {
  return mapDraftAttribute(draft, columnId, (attribute) => {
    return {
      ...omit(attribute, ["bucketGrain", "bucketColumnId"]),
      isIncluded: true,
      valueShape: "single",
    };
  });
}

/** Whether a column is the draft's label or one of its join keys. */
export function isKeyOrLabelColumn(
  draft: ChatProposedCaseType,
  columnId: string,
): boolean {
  return (
    draft.labelColumnId === columnId ||
    draft.sourceDatasets.some((sourceDataset) => {
      return sourceDataset.primaryKeyColumnId === columnId;
    })
  );
}

/**
 * Whether this source's join key is a column the draft maps from that same
 * dataset. A dataset the user just added has an empty key, which fails.
 */
export function hasJoinKey(
  draft: ChatProposedCaseType,
  sourceDataset: ChatProposedCaseType["sourceDatasets"][number],
): boolean {
  return draft.attributes.some((attribute) => {
    return (
      sourceDataset.primaryKeyColumnId.length > 0 &&
      attribute.datasetId === sourceDataset.datasetId &&
      attribute.columnId === sourceDataset.primaryKeyColumnId
    );
  });
}

function _columnIdsForDataset({
  draft,
  datasetId,
}: {
  draft: ChatProposedCaseType;
  datasetId: string;
}): ReadonlySet<string> {
  return new Set(
    draft.attributes.flatMap((attribute) => {
      return attribute.datasetId === datasetId ? [attribute.columnId] : [];
    }),
  );
}

function _hasSourceDataset({
  draft,
  datasetId,
}: {
  draft: ChatProposedCaseType;
  datasetId: string;
}): boolean {
  return draft.sourceDatasets.some((sourceDataset) => {
    return sourceDataset.datasetId === datasetId;
  });
}

function _withoutLabelFromColumns({
  draft,
  columnIds,
}: {
  draft: ChatProposedCaseType;
  columnIds: ReadonlySet<string>;
}): ChatProposedCaseType {
  if (!draft.labelColumnId || !columnIds.has(draft.labelColumnId)) {
    return draft;
  }
  return { ...draft, labelColumnId: undefined };
}

function _makeAddedColumn(
  column: CaseTypeDraftSourceColumn,
): ChatProposedCaseAttribute {
  return {
    datasetId: column.datasetId,
    columnId: column.columnId,
    name: column.name,
    isIncluded: true,
    valueShape: "single",
    valuePickerRuleType: "most_frequent",
  };
}

function _withAddedColumn({
  draft,
  column,
}: {
  draft: ChatProposedCaseType;
  column: CaseTypeDraftSourceColumn;
}): ChatProposedCaseType {
  return {
    ...draft,
    attributes: [...draft.attributes, _makeAddedColumn(column)],
  };
}

/**
 * The draft without one contributing dataset, including its columns. The
 * label is cleared when it named a column from that dataset.
 */
export function withoutSourceDataset(
  draft: ChatProposedCaseType,
  datasetId: string,
): ChatProposedCaseType {
  const removedColumnIds = _columnIdsForDataset({ draft, datasetId });
  const withoutLabel = _withoutLabelFromColumns({
    draft,
    columnIds: removedColumnIds,
  });
  return {
    ...withoutLabel,
    sourceDatasets: withoutLabel.sourceDatasets.filter((sourceDataset) => {
      return sourceDataset.datasetId !== datasetId;
    }),
    attributes: withoutLabel.attributes.filter((attribute) => {
      return attribute.datasetId !== datasetId;
    }),
  };
}

/**
 * The draft with one contributing dataset swapped for another. Columns from
 * the old dataset are dropped, and the replacement starts with no join key.
 */
export function withReplacedSourceDataset(
  draft: ChatProposedCaseType,
  datasetId: string,
  nextDatasetId: string,
): ChatProposedCaseType {
  if (
    datasetId === nextDatasetId ||
    !_hasSourceDataset({ draft, datasetId }) ||
    _hasSourceDataset({ draft, datasetId: nextDatasetId })
  ) {
    return draft;
  }
  const withoutOldDataset = withoutSourceDataset(draft, datasetId);
  return {
    ...withoutOldDataset,
    sourceDatasets: draft.sourceDatasets.map((sourceDataset) => {
      return sourceDataset.datasetId === datasetId
        ? { datasetId: nextDatasetId, primaryKeyColumnId: "" }
        : sourceDataset;
    }),
  };
}

/** The draft plus a contributing dataset that still needs a join key. */
export function withAddedSourceDataset(
  draft: ChatProposedCaseType,
  datasetId: string,
): ChatProposedCaseType {
  if (_hasSourceDataset({ draft, datasetId })) {
    return draft;
  }
  return {
    ...draft,
    sourceDatasets: [
      ...draft.sourceDatasets,
      { datasetId, primaryKeyColumnId: "" },
    ],
  };
}

/**
 * The draft with one more column of a contributing dataset. When that
 * dataset has no join key, the new column becomes it.
 */
export function withSourceColumn(
  draft: ChatProposedCaseType,
  column: CaseTypeDraftSourceColumn,
): ChatProposedCaseType {
  if (
    !_hasSourceDataset({ draft, datasetId: column.datasetId }) ||
    draft.attributes.some((attribute) => {
      return attribute.columnId === column.columnId;
    })
  ) {
    return draft;
  }
  const withColumn = _withAddedColumn({ draft, column });
  const sourceDataset = draft.sourceDatasets.find((candidate) => {
    return candidate.datasetId === column.datasetId;
  });
  if (sourceDataset && hasJoinKey(draft, sourceDataset)) {
    return withColumn;
  }
  return {
    ...withColumn,
    sourceDatasets: withColumn.sourceDatasets.map((candidate) => {
      return candidate.datasetId === column.datasetId
        ? { ...candidate, primaryKeyColumnId: column.columnId }
        : candidate;
    }),
  };
}

/**
 * The draft with this dataset's join key set to `columnId`. A column the
 * draft does not list yet is added when `columnName` is given.
 */
export function withPrimaryKeyColumn(
  draft: ChatProposedCaseType,
  datasetId: string,
  columnId: string,
  columnName: string | undefined,
): ChatProposedCaseType {
  if (!_hasSourceDataset({ draft, datasetId })) {
    return draft;
  }
  const hasAttribute = draft.attributes.some((attribute) => {
    return attribute.columnId === columnId;
  });
  if (!hasAttribute && columnName === undefined) {
    return draft;
  }
  const withAttribute = hasAttribute
    ? draft
    : _withAddedColumn({
        draft,
        column: {
          datasetId,
          columnId,
          name: columnName ?? "",
        },
      });
  const keyed = withKeyOrLabelColumn(withAttribute, columnId);
  return {
    ...keyed,
    sourceDatasets: keyed.sourceDatasets.map((sourceDataset) => {
      return sourceDataset.datasetId === datasetId
        ? { ...sourceDataset, primaryKeyColumnId: columnId }
        : sourceDataset;
    }),
  };
}

/** Updates a column's value shape unless it is locked as a key or label. */
export function withAttributeValueShape(
  draft: ChatProposedCaseType,
  columnId: string,
  valueShape: Exclude<ChatCaseValueShape, "bucketed_list">,
): ChatProposedCaseType {
  if (valueShape !== "single" && isKeyOrLabelColumn(draft, columnId)) {
    return draft;
  }
  return mapDraftAttribute(draft, columnId, (attribute) => {
    return {
      ...omit(attribute, ["bucketGrain", "bucketColumnId"]),
      valueShape,
    };
  });
}

/** Sets a column's bucketed-list config unless locked as key or label. */
export function withAttributeBucket(
  draft: ChatProposedCaseType,
  columnId: string,
  bucket: Readonly<{
    bucketGrain: ChatCaseBucketGrain;
    bucketColumnId: string | undefined;
  }>,
): ChatProposedCaseType {
  if (isKeyOrLabelColumn(draft, columnId)) {
    return draft;
  }
  return mapDraftAttribute(draft, columnId, (attribute) => {
    return {
      ...attribute,
      valueShape: "bucketed_list",
      bucketGrain: bucket.bucketGrain,
      bucketColumnId: bucket.bucketColumnId,
    };
  });
}

/** Appends a trimmed manual-entry attribute if not already present. */
export function withAddedManualEntryAttribute(
  draft: ChatProposedCaseType,
  trimmedName: string,
): ChatProposedCaseType {
  const isDuplicate = draft.manualEntryAttributes.some((attribute) => {
    return attribute.name === trimmedName;
  });
  if (isDuplicate) {
    return draft;
  }
  return {
    ...draft,
    manualEntryAttributes: [
      ...draft.manualEntryAttributes,
      { name: trimmedName, isIncluded: true },
    ],
  };
}
