import { getIssuesFromTextLayout } from "../../../textMetrics/getIssuesFromTextLayout";
import { getTextLayoutFromLines } from "../../../textMetrics/getTextLayoutFromLines";
import { getTextRunFromText } from "../../../textMetrics/getTextRunFromText";
import type {
  Result,
  TextLayout,
  TextStyle,
} from "../../../textMetrics/textMetrics.types";
import type { SingleLineTextSlot } from "./stockTextLayout.types";

/** Measures a literal line without turning overflow into wrapping. */
export function getSingleLineTextLayout(
  slot: SingleLineTextSlot,
  style: Readonly<TextStyle>,
): Result<TextLayout> {
  const run = getTextRunFromText({ text: slot.text, style });
  if (!run.ok) {
    return run;
  }
  const layout = getTextLayoutFromLines({
    text: slot.text,
    style,
    wrapped: slot.text
      ? [{ run: run.value, start: 0, end: slot.text.length }]
      : [],
  });
  const issues = getIssuesFromTextLayout({
    layout,
    style,
    constraints: { ...slot, maxLines: 1 },
  });
  return issues.length ? { ok: false, issues } : { ok: true, value: layout };
}
