import { GadgetDescriptors } from "$/models/DataPage/gadgets/GadgetDescriptors/GadgetDescriptors.ts";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument.ts";
import type {
  AppliedFilter,
  FilterTest,
} from "$/models/DataPage/filters/AppliedFilter.types.ts";
import type { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices.ts";
import type { OpenedGadgetDescriptor } from "$/models/DataPage/gadgets/defineGadgetDescriptor/defineGadgetDescriptor.ts";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types.ts";

/** Why a block does not follow a filter that is in use. */
export type FilterSkipReason =
  /** The block's data has no such field. */
  | "no_field"

  /** The data has a field of that name which the filter does not target. */
  | "not_linked"

  /** The block has its own filter on that field. */
  | "own_filter"

  /** A person turned the page filter off for this block. */
  | "turned_off"

  /** The block's result no longer has rows to filter by that field. */
  | "totals_only"

  /** This kind of block reads no data that filters can narrow. */
  | "not_supported";

/** The filters one block follows, and why it does not follow the others. */
export type BlockFilterScope = {
  /** One entry for each field a followed filter narrows. */
  applied: AppliedFilter[];
  skipped: Array<{
    filterId: string;
    label: string;
    reason: FilterSkipReason;
  }>;
};

const EMPTY_SCOPE: BlockFilterScope = { applied: [], skipped: [] };

function _isSameTarget({
  first,
  second,
}: {
  first: Readonly<DataPageDocument.FieldTarget>;
  second: Readonly<DataPageDocument.FieldTarget>;
}): boolean {
  if ("datasetId" in first) {
    return (
      "datasetId" in second &&
      first.datasetId === second.datasetId &&
      first.columnName === second.columnName
    );
  }
  return (
    "caseTypeId" in second &&
    first.caseTypeId === second.caseTypeId &&
    first.fieldId === second.fieldId
  );
}

/** Explains why a block can follow none of a filter's targets. */
function _getSkipReason(
  options: Readonly<{
    filter: DataPageDocument.Filter;
    opened: OpenedGadgetDescriptor;
    fields: SourceFields;
  }>,
): FilterSkipReason {
  const { filter, opened, fields } = options;
  if (opened.loadRequest.type !== "rows") {
    return "not_supported";
  }
  const { datasetIds, caseTypeIds } = opened.sources;
  const isInData = filter.targets.some((target) => {
    return "datasetId" in target
      ? datasetIds.includes(target.datasetId) &&
          (fields.datasets[target.datasetId] ?? []).includes(target.columnName)
      : caseTypeIds.includes(target.caseTypeId) &&
          (fields.caseTypes[target.caseTypeId] ?? []).includes(target.fieldId);
  });
  if (isInData) {
    return "totals_only";
  }
  const names = filter.targets.flatMap((target) => {
    return "datasetId" in target ? [target.columnName.toLowerCase()] : [];
  });
  const hasSameName = datasetIds.some((datasetId) => {
    return (fields.datasets[datasetId] ?? []).some((columnName) => {
      return names.includes(columnName.toLowerCase());
    });
  });
  return hasSameName ? "not_linked" : "no_field";
}

type GetFilterScopeOptions = {
  filter: DataPageDocument.Filter;
  test: FilterTest;
  opened: OpenedGadgetDescriptor;
  filterFields: readonly DataPageDocument.FieldTarget[];
  fields: SourceFields;

  /** The block's own filters that win over this one. */
  overridingFilters: readonly DataPageDocument.Filter[];
  isTurnedOff: boolean;
};

/** What one block does with one filter that is in use. */
function _getFilterScope(
  options: Readonly<GetFilterScopeOptions>,
): BlockFilterScope {
  const { filter, test, filterFields, overridingFilters } = options;
  const { id: filterId, label } = filter;
  const skip = (reason: FilterSkipReason): BlockFilterScope => {
    return { applied: [], skipped: [{ filterId, label, reason }] };
  };
  const targets = filter.targets.filter((target) => {
    return filterFields.some((field) => {
      return _isSameTarget({ first: field, second: target });
    });
  });
  if (targets.length === 0) {
    return skip(_getSkipReason(options));
  }
  const isOverridden = overridingFilters.some((ownFilter) => {
    return ownFilter.targets.some((ownTarget) => {
      return targets.some((target) => {
        return _isSameTarget({ first: ownTarget, second: target });
      });
    });
  });
  if (isOverridden) {
    return skip("own_filter");
  }
  // Checked last, so that turning a filter back on always does something.
  if (options.isTurnedOff) {
    return skip("turned_off");
  }
  return {
    applied: targets.map((target) => {
      return { filterId, label, target, test };
    }),
    skipped: [],
  };
}

/** What one block does with each of some filters that is in use. */
function _getFilterScopes({
  block,
  candidates,
  isPageFilter,
  choices,
  ...scopeOptions
}: Readonly<
  Pick<
    GetFilterScopeOptions,
    "opened" | "filterFields" | "fields" | "overridingFilters"
  > & {
    block: Readonly<DataPageDocument.GadgetBlock>;
    candidates: readonly DataPageDocument.Filter[];
    choices: FilterChoices;

    /** Whether the block can turn these filters off. */
    isPageFilter: boolean;
  }
>): BlockFilterScope[] {
  return candidates.flatMap((filter) => {
    const test = choices[filter.id];
    if (!test) {
      return [];
    }
    const isTurnedOff =
      isPageFilter &&
      (block.pageFilters === "none" ||
        (block.pageFilters?.except.includes(filter.id) ?? false));
    return [_getFilterScope({ ...scopeOptions, filter, test, isTurnedOff })];
  });
}

type GetOptions = {
  block: Readonly<DataPageDocument.GadgetBlock>;
  filters: readonly DataPageDocument.Filter[];
  choices: FilterChoices;
  fields: Readonly<SourceFields>;

  /** Accepted for fields linked across datasets, and not read. */
  fieldLinks?: readonly DataPageDocument.FieldLink[];
};

/**
 * Decides which filters one block follows, for example to narrow its rows and
 * to tell a reader why a filter did not change it.
 */
export const BlockFilterScope = {
  /** The scope of a block that no filter in use concerns. */
  empty: EMPTY_SCOPE,

  /**
   * The block's scope for the page's filters and its own. A filter with no
   * choice is left out, and a block that is not set up yet has an empty scope.
   * A chart whose SQL cannot be read must first have its stored columns matched
   * to its current result, or it follows nothing.
   */
  get: (options: Readonly<GetOptions>): BlockFilterScope => {
    const { block, filters, choices, fields } = options;
    const opened = GadgetDescriptors.openBlock(block);
    if (!opened?.isReady) {
      return EMPTY_SCOPE;
    }
    const ownFilters = block.ownFilters ?? [];
    const shared = {
      block,
      choices,
      opened,
      fields,
      filterFields: opened.getFilterFields(fields),
    };
    const scopes = [
      ..._getFilterScopes({
        ...shared,
        candidates: filters,
        overridingFilters: ownFilters,
        isPageFilter: true,
      }),
      ..._getFilterScopes({
        ...shared,
        candidates: ownFilters,
        overridingFilters: [],
        isPageFilter: false,
      }),
    ];
    return {
      applied: scopes.flatMap((scope) => {
        return scope.applied;
      }),
      skipped: scopes.flatMap((scope) => {
        return scope.skipped;
      }),
    };
  },
};
