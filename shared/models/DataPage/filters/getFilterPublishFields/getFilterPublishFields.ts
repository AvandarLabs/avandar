import { makeBucketMap, prop } from "@avandar/utils";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope.ts";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types.ts";

/** A field that filters read, and who reads it. */
type FilterPublishField = {
  target: DataPageDocument.FieldTarget;
  filterIds: string[];

  /** The blocks that follow one of those filters on this field. */
  blockIds: string[];
};

function _getTargetKey(
  target: Readonly<DataPageDocument.FieldTarget>,
): string {
  return JSON.stringify(
    "datasetId" in target
      ? [target.datasetId, target.columnName]
      : [target.caseTypeId, target.fieldId],
  );
}

/**
 * Lists the fields that a page's filters and its blocks' own filters read, for
 * example so that publishing a page makes those fields readable along with the
 * ones its blocks show. A filter counts even when it keeps every row, because a
 * reader can use it. A field that no block follows a filter on is left out.
 *
 * Every chart's stored columns must first be matched to its current result, so
 * that the fields listed here are the ones the page filters by.
 */
export function getFilterPublishFields(
  options: Readonly<{
    document: Readonly<DataPageDocument.T>;
    fields: Readonly<SourceFields>;
  }>,
): FilterPublishField[] {
  const { document, fields } = options;
  const blocks = DataPageDocument.getGadgetBlocks(document);
  // A block's scope leaves out a filter with no choice, so every filter gets a
  // stand-in one. Which fields it follows does not depend on the choice.
  const choices = Object.fromEntries(
    [
      ...document.filters,
      ...blocks.flatMap((block) => {
        return block.ownFilters ?? [];
      }),
    ].map((filter) => {
      return [filter.id, { contains: "" }];
    }),
  );
  const reads = blocks.flatMap((block) => {
    const { applied } = BlockFilterScope.get({
      block,
      filters: document.filters,
      choices,
      fields,
    });
    return applied.map(({ filterId, target }) => {
      return { filterId, target, blockId: block.id };
    });
  });
  const readsByTarget = makeBucketMap(reads, {
    keyFn: (read) => {
      return _getTargetKey(read.target);
    },
  });
  return [...readsByTarget.values()].map((targetReads) => {
    return {
      // A bucket is only made for a read, so it has a first one.
      target: targetReads[0]!.target,
      filterIds: [...new Set(targetReads.map(prop("filterId")))],
      blockIds: [...new Set(targetReads.map(prop("blockId")))],
    };
  });
}
