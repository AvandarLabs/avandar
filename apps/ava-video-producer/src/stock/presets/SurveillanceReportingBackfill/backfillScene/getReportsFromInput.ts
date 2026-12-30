import { prop, propEq } from "@avandar/utils";
import type { Input } from "../SurveillanceReportingBackfill.schema";

/** One report, by its place in the list, its day and its turn. */
export type Report = {
  id: string;
  /** Its place in the authored list. Its number is the one after it. */
  index: number;
  /** The place of its day in the authored days. */
  column: number;
  /** How many reports lie under it in its column at the end. */
  rank: number;
  /** Its turn among the late reports, or none if it was there before. */
  arrival: number | undefined;
};

/** Records from the earlier snapshot first, then by ID. */
function _getSortedRecords(records: Input["records"]): Input["records"] {
  return [...records].sort((first, second) => {
    return (
      first.firstSnapshot - second.firstSnapshot ||
      (first.id < second.id ? -1 : first.id > second.id ? 1 : 0)
    );
  });
}

/**
 * All reports in the one order that columns, numbers, the tray and the list
 * read: those of the earlier snapshot first, then the late ones as they
 * arrive. It depends on their IDs only, so the authored order changes
 * nothing but the numbers on them.
 */
export function getReportsFromInput({ records, eventBins }: Input): Report[] {
  const sorted = _getSortedRecords(records);
  const late = sorted.filter(propEq("firstSnapshot", 1)).map(prop("id"));
  return sorted.map(({ id, eventBinId, firstSnapshot }) => {
    return {
      id,
      index: records.findIndex(propEq("id", id)),
      column: eventBins.findIndex(propEq("id", eventBinId)),
      rank: sorted
        .filter(propEq("eventBinId", eventBinId))
        .findIndex(propEq("id", id)),
      arrival: firstSnapshot === 1 ? late.indexOf(id) : undefined,
    };
  });
}
