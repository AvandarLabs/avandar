import { omit } from "@avandar/utils";
import {
  asTrimmedString,
  asUuid,
  createColumnInfosByIdFromColumns,
  parseValueShape,
  toCatalogAllowedRuleType,
} from "@sbfn/chat/PostChatMessages/parsing/parseProposeCaseTypeFields.ts";
import { parseProposedCaseStatuses } from "@sbfn/chat/PostChatMessages/parsing/parseProposedCaseStatuses.ts";
import { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus.ts";
import type {
  ChatCaseSourceDataset,
  ChatProposedCaseAttribute,
  ChatProposedCaseType,
  ChatProposedManualEntryAttribute,
} from "$/types/chat.types.ts";
import type {
  CatalogColumn,
  ColumnInfosById,
} from "@sbfn/chat/PostChatMessages/parsing/parseProposeCaseTypeFields.ts";

function _parseSourceDataset(raw: unknown): ChatCaseSourceDataset | undefined {
  if (!raw || typeof raw !== "object") {
    return undefined;
  }
  const record = raw as Record<string, unknown>;
  const datasetId = asUuid(record.datasetId);
  const primaryKeyColumnId = asUuid(record.primaryKeyColumnId);
  // A source without a join key cannot be matched to the spine, so it is
  // dropped rather than carried into a draft that would fail to build.
  if (!datasetId || !primaryKeyColumnId) {
    return undefined;
  }
  return { datasetId, primaryKeyColumnId };
}

function _parseAttribute({
  raw,
  columnInfosById,
}: {
  raw: unknown;
  columnInfosById: ColumnInfosById;
}): ChatProposedCaseAttribute | undefined {
  if (!raw || typeof raw !== "object") {
    return undefined;
  }
  const record = raw as Record<string, unknown>;
  const datasetId = asUuid(record.datasetId);
  const columnId = asUuid(record.columnId);
  const name = asTrimmedString(record.name);
  if (!datasetId || !columnId || !name) {
    return undefined;
  }
  const description = asTrimmedString(record.description);
  return {
    datasetId,
    columnId,
    // Every case type has a built-in `status`, and a dataset `status` column
    // is common, so the attribute is renamed rather than dropped.
    name: ConceptStatus.toNonReservedAttributeName(name),
    isIncluded: record.isIncluded !== false,
    ...parseValueShape({ record, datasetId, columnInfosById }),
    valuePickerRuleType: toCatalogAllowedRuleType({
      rawRuleType: record.valuePickerRuleType,
      columnDataType: columnInfosById.get(columnId)?.dataType,
    }),
    ...(description ? { description } : {}),
  };
}

function _parseManualEntryAttribute(
  raw: unknown,
): ChatProposedManualEntryAttribute | undefined {
  if (!raw || typeof raw !== "object") {
    return undefined;
  }
  const record = raw as Record<string, unknown>;
  const name = asTrimmedString(record.name);
  if (!name) {
    return undefined;
  }
  const description = asTrimmedString(record.description);
  return {
    name: ConceptStatus.toNonReservedAttributeName(name),
    isIncluded: record.isIncluded === true,
    ...(description ? { description } : {}),
  };
}

function _parseList<TParsed>({
  raw,
  parseItem,
}: {
  raw: unknown;
  parseItem: (item: unknown) => TParsed | undefined;
}): TParsed[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map(parseItem).filter((item): item is TParsed => {
    return item !== undefined;
  });
}

/**
 * Keeps the first entry per dataset. A dataset listed twice would give the
 * relation builder two candidate join keys for the same source, and which one
 * won would depend on iteration order.
 */
function _dedupeSourceDatasets(
  sourceDatasets: readonly ChatCaseSourceDataset[],
): ChatCaseSourceDataset[] {
  const seenDatasetIds = new Set<string>();
  return sourceDatasets.filter((sourceDataset) => {
    if (seenDatasetIds.has(sourceDataset.datasetId)) {
      return false;
    }
    seenDatasetIds.add(sourceDataset.datasetId);
    return true;
  });
}

/**
 * A join key matches rows to a case and the label names it, and neither can
 * be a list of either kind, so those columns keep one value, without a
 * period, whatever the model proposed.
 */
function _withKeyAndLabelColumnsSingle(
  options: Readonly<{
    attributes: readonly ChatProposedCaseAttribute[];
    sourceDatasets: readonly ChatCaseSourceDataset[];
    labelColumnId: string | undefined;
  }>,
): ChatProposedCaseAttribute[] {
  const singleColumnIds = new Set([
    ...options.sourceDatasets.map((sourceDataset) => {
      return sourceDataset.primaryKeyColumnId;
    }),
    ...(options.labelColumnId ? [options.labelColumnId] : []),
  ]);
  return options.attributes.map((attribute) => {
    return singleColumnIds.has(attribute.columnId)
      ? {
          ...omit(attribute, ["bucketGrain", "bucketColumnId"]),
          valueShape: "single",
        }
      : attribute;
  });
}

/**
 * The proposed dataset attributes that read a declared source. An attribute
 * naming a dataset with no join key would make the whole concept unqueryable,
 * so it is dropped here instead of surfacing later as a failed query. A join
 * key and the label column keep one value whatever the model proposed.
 */
function _parseSourceAttributes(
  options: Readonly<{
    rawAttributes: unknown;
    sourceDatasets: readonly ChatCaseSourceDataset[];
    columnInfosById: ColumnInfosById;
    labelColumnId: string | undefined;
  }>,
): ChatProposedCaseAttribute[] {
  const sourceDatasetIds = new Set(
    options.sourceDatasets.map((sourceDataset) => {
      return sourceDataset.datasetId;
    }),
  );
  const sourceAttributes = _parseList({
    raw: options.rawAttributes,
    parseItem: (item) => {
      return _parseAttribute({
        raw: item,
        columnInfosById: options.columnInfosById,
      });
    },
  }).filter((attribute) => {
    return sourceDatasetIds.has(attribute.datasetId);
  });
  return _withKeyAndLabelColumnsSingle({
    attributes: sourceAttributes,
    sourceDatasets: options.sourceDatasets,
    labelColumnId: options.labelColumnId,
  });
}

/** The tool call's arguments as a record, or undefined when not valid JSON. */
function _parseArgsRecord(
  argsJson: string | undefined,
): Record<string, unknown> | undefined {
  if (!argsJson) {
    return undefined;
  }
  try {
    return JSON.parse(argsJson) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

/**
 * Parses a `proposeCaseType` tool call into the editable draft the client
 * renders. Missing optional fields are defaulted rather than rejected so a
 * partial proposal still reaches the card, where the user can finish it.
 *
 * Attributes are held to the declared sources, and an attribute named like the
 * built-in `status` is renamed. A status set is kept only when it is valid
 * whole; otherwise the draft carries none and the client supplies the default
 * set.
 *
 * A value rule its column's catalog type does not allow becomes
 * `most_frequent`. A list or per-period field keeps its rule too, so the card
 * can switch it back to one value. A per-period field needs a period and a
 * date or timestamp column of its dataset that the catalog lists, or it is
 * read as one value. A join key and the label column always keep one value.
 */
export function parseProposeCaseType(
  argsJson: string | undefined,
  options: Readonly<{ columns: readonly CatalogColumn[] }>,
): ChatProposedCaseType | undefined {
  const record = _parseArgsRecord(argsJson);
  if (!record) {
    return undefined;
  }

  const name = asTrimmedString(record.name);
  const sourceDatasets = _dedupeSourceDatasets(
    _parseList({ raw: record.sourceDatasets, parseItem: _parseSourceDataset }),
  );
  if (!name || sourceDatasets.length === 0) {
    return undefined;
  }

  const labelColumnId = asUuid(record.labelColumnId);
  const attributes = _parseSourceAttributes({
    rawAttributes: record.attributes,
    sourceDatasets,
    columnInfosById: createColumnInfosByIdFromColumns(options.columns),
    labelColumnId,
  });
  const hasLabelAttribute = attributes.some((attribute) => {
    return attribute.columnId === labelColumnId;
  });
  const description = asTrimmedString(record.description);

  return {
    name,
    allowManualCreation: record.allowManualCreation === true,
    sourceDatasets,
    attributes,
    manualEntryAttributes: _parseList({
      raw: record.manualEntryAttributes,
      parseItem: _parseManualEntryAttribute,
    }),
    ...(description ? { description } : {}),
    ...(labelColumnId && hasLabelAttribute ? { labelColumnId } : {}),
    ...parseProposedCaseStatuses({
      rawStatuses: record.statuses,
      rawDefaultStatusName: record.defaultStatusName,
    }),
  };
}

/**
 * Builds the assistant prose that introduces a draft card when the model
 * returned a proposal with no prose of its own.
 */
export function caseTypeDraftIntro(caseTypeName: string): string {
  return `Here is a draft "${caseTypeName}" case type. Tweak anything below, then create it.`;
}
