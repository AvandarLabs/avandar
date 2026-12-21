import { getIssuesFromTextLayout } from "../../../textMetrics/getIssuesFromTextLayout";
import { getTextLayoutFromLines } from "../../../textMetrics/getTextLayoutFromLines";
import { getTextRunFromText } from "../../../textMetrics/getTextRunFromText";
import { getLiteralTextRunFromText } from "../../../textMetrics/literalDataText/getLiteralTextRunFromText";
import { getFieldFromUnsupportedGeometry } from "./getFieldFromUnsupportedGeometry";
import {
  getSingleLineBoundsInputIssues,
  getSingleLineBoundsIssues,
} from "./getSingleLineBoundsIssues";
import type {
  Result,
  TextIssue,
  TextLayout,
  TextStyle,
} from "../../../textMetrics/textMetrics.types";
import type { SingleLineTextSlot } from "./stockTextLayout.types";

function _getSingleLineInputIssues(slot: SingleLineTextSlot): TextIssue[] {
  if (slot.unsupportedGeometry) {
    return [
      {
        reason: "unsupported-geometry",
        field:
          slot.unsupportedGeometryField ??
          getFieldFromUnsupportedGeometry(slot.unsupportedGeometry),
      },
    ];
  }
  return getSingleLineBoundsInputIssues(slot);
}

/**
 * Measures one literal text line without turning overflow into wrapping.
 *
 * Use for single-line stock text slots during preflight and checked layout.
 */
export function getSingleLineTextLayout(
  slot: SingleLineTextSlot,
  style: Readonly<TextStyle>,
): Result<TextLayout> {
  const inputIssues = _getSingleLineInputIssues(slot);
  if (inputIssues.length) {
    return { ok: false, issues: inputIssues };
  }
  const run =
    slot.displayPolicy === "literal-data"
      ? getLiteralTextRunFromText({ text: slot.text, style })
      : getTextRunFromText({ text: slot.text, style });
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
  const issues = [
    ...getIssuesFromTextLayout({
      layout,
      style,
      constraints: { ...slot, maxLines: 1 },
    }),
    ...getSingleLineBoundsIssues(slot, layout),
  ];
  return issues.length ? { ok: false, issues } : { ok: true, value: layout };
}
