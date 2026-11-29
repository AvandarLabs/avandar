import { getTextBoundsFromRun } from "../../../textMetrics/getTextBoundsFromRun";
import { getUnionFromBounds } from "../../../textMetrics/getUnionFromBounds";
import type {
  TextIssue,
  TextLayout,
} from "../../../textMetrics/textMetrics.types";
import type { TextSlot } from "./stockTextLayout.types";

/** Validates the explicit authored rectangle before generic measurement. */
export function getSingleLineBoundsInputIssues(slot: TextSlot): TextIssue[] {
  const bounds = slot.availableBounds;
  if (bounds === undefined) {
    return [];
  }
  return bounds !== null &&
    typeof bounds === "object" &&
    [
      bounds.x,
      bounds.y,
      bounds.width,
      bounds.height,
      bounds.x + bounds.width,
      bounds.y + bounds.height,
    ].every(Number.isFinite) &&
    bounds.width > 0 &&
    bounds.height > 0
    ? []
    : [{ reason: "invalid-input", field: "availableBounds" }];
}

/** Reports anchored advance and actual ink that escape caller geometry. */
export function getSingleLineBoundsIssues(
  slot: TextSlot,
  layout: Readonly<TextLayout>,
): TextIssue[] {
  const available = slot.availableBounds;
  if (!available) {
    return [];
  }
  const firstBaseline = layout.lines[0]?.baseline ?? 0;
  const bounds = getUnionFromBounds(
    layout.lines.flatMap((line) => {
      return line.run.graphemes.length
        ? [
            getTextBoundsFromRun({
              run: line.run,
              anchor: slot.anchor ?? "start",
              baseline: slot.y + line.baseline - firstBaseline,
            }),
          ]
        : [];
    }),
  );
  if (!bounds) {
    return [];
  }
  // Generic presentation fixes round joins, whose ink outset is half a stroke.
  const stroke = (slot.role.strokeWidth ?? 0) / 2;
  const requiredBounds = {
    xMin: bounds.xMin + slot.x - stroke,
    xMax: bounds.xMax + slot.x + stroke,
    yMin: bounds.yMin - stroke,
    yMax: bounds.yMax + stroke,
    width: bounds.width + stroke * 2,
    height: bounds.height + stroke * 2,
  };
  const reasons: Array<TextIssue["reason"]> = [];
  if (
    requiredBounds.xMin < available.x ||
    requiredBounds.xMax > available.x + available.width
  ) {
    reasons.push("word-overflow");
  }
  if (
    requiredBounds.yMin < available.y ||
    requiredBounds.yMax > available.y + available.height
  ) {
    reasons.push("height-overflow");
  }
  return reasons.map((reason) => {
    return {
      reason,
      field: "availableBounds",
      requiredBounds,
      requiredWidth: requiredBounds.width,
      requiredHeight: requiredBounds.height,
      requiredLines: layout.lines.length,
    };
  });
}
