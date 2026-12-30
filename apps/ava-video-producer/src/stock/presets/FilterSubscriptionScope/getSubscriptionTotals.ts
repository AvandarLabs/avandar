import { SUBSCRIPTION_CUES } from "./subscriptionCues.constants";
import type { Input } from "./FilterSubscriptionScope.schema";

type Record = Input["records"][number];

/** The rows a view counts on one frame, and what they come to. */
export type SubscriptionTotals = {
  isFiltered: boolean;
  records: Record[];
  sum: number;
};

/** Digits a sum of fractions is right to. */
const PRECISION = 12;

/**
 * What a view shows on a frame. Rows, sum and count come from one list, so
 * they change on the same frame, and only in a view that listens.
 */
export function getSubscriptionTotals({
  input,
  view,
  frame,
}: Readonly<{
  input: Input;
  view: Input["views"][number];
  frame: number;
}>): SubscriptionTotals {
  const isFiltered = view.subscribed && frame >= SUBSCRIPTION_CUES.filter;
  const records = input.records.filter(({ category }) => {
    return !isFiltered || category === input.selectedCategory;
  });
  const sum = records.reduce((total, { value }) => {
    return total + value;
  }, 0);
  return { isFiltered, records, sum: Number(sum.toPrecision(PRECISION)) };
}
