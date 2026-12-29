import { propEq } from "@avandar/utils";
import type { Input } from "./StatePreservingSourceRefresh.schema";

/** What the source does to a case: rename it, nothing, or leave it out. */
export type RefreshKind = "changed" | "same" | "missing";

/** One existing case and what the refresh does to it. */
export type RefreshStep = {
  record: Input["records"][number];
  /** The place of the case, which the source never changes. */
  index: number;
  /** Its row in the source, or undefined when the source has none. */
  source: Input["sourceRows"][number] | undefined;
  sourceIndex: number;
  kind: RefreshKind;
};

/**
 * What a refresh does to every existing case, matched by its exact ID. The
 * cases keep their order, whatever the order of the source is.
 */
export function getRefreshPlanFromInput({
  records,
  sourceRows,
}: Readonly<Input>): RefreshStep[] {
  return records.map((record, index) => {
    const sourceIndex = sourceRows.findIndex(propEq("id", record.id));
    const source = sourceRows.at(sourceIndex);
    if (sourceIndex < 0 || !source) {
      return { record, index, source: undefined, sourceIndex, kind: "missing" };
    }
    const kind = source.label === record.label ? "same" : "changed";
    return { record, index, source, sourceIndex, kind };
  });
}
