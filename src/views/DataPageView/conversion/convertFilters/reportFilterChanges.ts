import { getLegacyFilterValues } from "./legacyFilterValues";
import type { ConversionChange } from "../ConversionChange.types";
import type { LegacyFilter } from "./legacyFilterValues";

/** Reports text patterns whose meaning changes on conversion. */
export function reportTextPattern({
  filter,
  changes,
  blockId,
}: Readonly<{
  filter: LegacyFilter;
  changes: ConversionChange[];
  blockId?: string;
}>): void {
  const [pattern] = getLegacyFilterValues(filter);
  if (filter.mode !== "contains" || !pattern) {
    return;
  }
  const differences = [
    ...(pattern.trim() !== pattern
      ? ["Leading and trailing spaces are removed."]
      : []),
    ...(/[%_]/.test(pattern)
      ? ["Percent signs and underscores now match themselves."]
      : []),
  ];
  if (differences.length) {
    changes.push({
      ...(blockId === undefined ? {} : { blockId }),
      kind: "filter_text_pattern",
      detail: `“${filter.record.label}” starts with “${pattern}”. ${differences.join(" ")}`,
    });
  }
}

/** Reports a change in exact text matching. */
export function reportSelectTextMatching({
  blockId,
  filter,
  changes,
}: Readonly<{
  blockId: string;
  filter: LegacyFilter;
  changes: ConversionChange[];
}>): void {
  if (filter.mode !== "contains") {
    changes.push({
      blockId,
      kind: "filter_text_pattern",
      detail: `“${filter.record.label}” ignores leading and trailing spaces in choices and text values. That can change which rows match a selection.`,
    });
  }
}

/** Reports text matching differences for a chart. */
export function reportChartTextRisks({
  blockId,
  filter,
  changes,
}: Readonly<{
  blockId: string;
  filter: LegacyFilter;
  changes: ConversionChange[];
}>): void {
  reportTextPattern({ filter, changes, blockId });
  reportSelectTextMatching({ blockId, filter, changes });
}

/** Reports a chart whose filter target is uncertain. */
export function reportUnverifiedResult({
  blockId,
  filter,
  changes,
}: Readonly<{
  blockId: string;
  filter: LegacyFilter;
  changes: ConversionChange[];
}>): void {
  changes.push({
    blockId,
    kind: "numbers_may_change",
    detail: `The result columns for “${filter.record.label}” could not be verified. The chart may show different numbers.`,
  });
}

/** Reports that a converted filter can change chart numbers. */
export function numbersMayChange({
  blockId,
  filter,
  changes,
}: Readonly<{
  blockId: string;
  filter: LegacyFilter;
  changes: ConversionChange[];
}>): void {
  changes.push({
    blockId,
    kind: "numbers_may_change",
    detail: `The chart may show different numbers with “${filter.record.label}”.`,
  });
}
