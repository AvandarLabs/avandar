import type { TextFitHint } from "../../../textFit/textFit.types";
import type { Input } from "../RecurringLeakPrevention.schema";

/** Names the authored label that some words were taken from. */
export function getLabelFit(label: keyof Input["labels"]): TextFitHint {
  return { slotId: `labels.${label}`, fieldPath: ["labels", label] };
}
