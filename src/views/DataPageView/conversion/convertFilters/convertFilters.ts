import { prop } from "@avandar/utils";
import { getChartChange } from "./convertChartFilters";
import { FilterChangeReports } from "./FilterChangeReports";
import {
  readPageFilters,
  inspectChart,
  getPageCandidates,
} from "./inspectLegacyFilters";
import { LegacyFilterMerges } from "./LegacyFilterMerges";
import { LegacyFilterValues } from "./LegacyFilterValues";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { ConversionChange } from "../ConversionChange.types";
import type { GenericBlock } from "../upgradeStoredConfig/upgradeStoredConfig";
import type { LegacyChartInput, ChartChange } from "./filterConversionTypes";

export type { LegacyChartInput } from "./filterConversionTypes";

function _makePageFilters({
  page,
  changes,
}: Readonly<{
  page: ReturnType<typeof LegacyFilterMerges.mergePageCandidates>["page"];
  changes: ConversionChange[];
}>) {
  return page.map((candidate) => {
    const filter = LegacyFilterValues.makeFilterFromLegacy(candidate);
    changes.push({
      kind: "filter_moved",
      detail: `“${filter.label}” moved to the page's filter bar.`,
    });
    FilterChangeReports.reportTextPattern({
      filter: candidate.filter,
      changes,
    });
    return filter;
  });
}

function _getUsedFilterIds(
  filters: ReturnType<typeof _makePageFilters>,
): Set<string> {
  const usedIds = new Set(filters.map(prop("id")));
  return usedIds;
}

/**
 * Converts visible legacy filter blocks and chart filters into page filters,
 * chart settings changes, and differences to include in the dry-run report.
 */
export function convertFilters({
  filterBlocks,
  charts,
  fields,
}: Readonly<{
  filterBlocks: readonly GenericBlock[];
  charts: readonly LegacyChartInput[];
  fields: SourceFields;
}>): {
  filters: DataPageDocument.Filter[];
  chartChanges: Map<string, ChartChange>;
  changes: ConversionChange[];
} {
  const changes: ConversionChange[] = [];
  const legacy = readPageFilters({ filterBlocks, changes });
  const chartFilters = charts.map((chart) => {
    return inspectChart({ input: chart, page: legacy, fields, changes });
  });
  const candidates = getPageCandidates({
    page: legacy,
    charts: chartFilters,
    changes,
  });
  const { page, pageMerges } = LegacyFilterMerges.mergePageCandidates({
    candidates,
    charts: chartFilters,
    changes,
  });
  const filters = _makePageFilters({ page, changes });
  const usedIds = _getUsedFilterIds(filters);
  const chartChanges = new Map<string, ChartChange>();
  chartFilters.forEach((chart) => {
    const change = getChartChange({ chart, page, fields, usedIds, changes });
    if (Object.keys(change).length > 0) {
      chartChanges.set(chart.input.block.id, change);
    }
  });
  const mergeChanges = pageMerges.map(LegacyFilterMerges.reportPageMerge);
  return { filters, chartChanges, changes: [...changes, ...mergeChanges] };
}
