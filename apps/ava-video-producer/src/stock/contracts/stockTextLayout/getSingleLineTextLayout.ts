import { getIssuesFromTextLayout } from "../../../textMetrics/getIssuesFromTextLayout";
import { getTextLayoutFromLines } from "../../../textMetrics/getTextLayoutFromLines";
import { getTextRunFromText } from "../../../textMetrics/getTextRunFromText";
import { getLiteralTextRunFromText } from "../../../textMetrics/literalDataText/getLiteralTextRunFromText";
import {
  getSingleLineBoundsInputIssues,
  getSingleLineBoundsIssues,
} from "./getSingleLineBoundsIssues";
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
  if (slot.unsupportedGeometry) {
    return {
      ok: false,
      issues: [
        {
          reason: "unsupported-geometry",
          field:
            slot.unsupportedGeometryField ??
            (slot.unsupportedGeometry === "rough-edge"
              ? "components.Edge.sketch"
              : slot.unsupportedGeometry === "text-effect"
                ? "text-effect"
                : slot.unsupportedGeometry === "scale-arrive"
                  ? "motion.entranceStyle"
                  : slot.unsupportedGeometry === "legacy-neighbor"
                    ? "legacy-neighbor"
                    : slot.unsupportedGeometry === "rough-shape"
                      ? "sketch.shape"
                      : "sketch.box"),
        },
      ],
    };
  }
  const inputIssues = getSingleLineBoundsInputIssues(slot);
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
