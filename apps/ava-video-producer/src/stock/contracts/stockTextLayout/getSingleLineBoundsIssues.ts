import { isDefined } from "@avandar/utils";
import { getTextBoundsFromRun } from "../../../textMetrics/getTextBoundsFromRun";
import { getUnionFromBounds } from "../../../textMetrics/getUnionFromBounds";
import type {
  TextBounds,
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

function _getRequiredBounds({
  slot,
  layout,
}: Readonly<{ slot: TextSlot; layout: Readonly<TextLayout> }>):
  | TextBounds
  | undefined {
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
    return undefined;
  }
  // Generic presentation fixes round joins, whose ink outset is half a stroke.
  const stroke = (slot.role.strokeWidth ?? 0) / 2;
  return {
    xMin: bounds.xMin + slot.x - stroke,
    xMax: bounds.xMax + slot.x + stroke,
    yMin: bounds.yMin - stroke,
    yMax: bounds.yMax + stroke,
    width: bounds.width + stroke * 2,
    height: bounds.height + stroke * 2,
  };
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
  const requiredBounds = _getRequiredBounds({ slot, layout });
  if (!requiredBounds) {
    return [];
  }
  const reasons = [
    requiredBounds.xMin < available.x ||
    requiredBounds.xMax > available.x + available.width
      ? ("word-overflow" as const)
      : undefined,
    requiredBounds.yMin < available.y ||
    requiredBounds.yMax > available.y + available.height
      ? ("height-overflow" as const)
      : undefined,
  ].filter(isDefined);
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
