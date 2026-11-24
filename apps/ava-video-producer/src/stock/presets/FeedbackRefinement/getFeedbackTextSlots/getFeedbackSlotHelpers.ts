import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import { getChartMotionProgressBounds } from "../../legacy/getChartCounterRange";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../FeedbackRefinement.schema";

/** Slot producer context for FeedbackRefinement slot helpers. */
export type FeedbackSlotContext = StockTextSlotContext<Input>;

/** Authored geometry of one fixed-size FeedbackRefinement text slot. */
export type FeedbackSlotShape = Readonly<{
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
}>;

/** Scaled rounded-corner radii for FeedbackRefinement boxes. */
export type FeedbackMetrics = Readonly<{
  draftCorner: number;
  noteCorner: number;
}>;

/**
 * Builds one fixed-size wrapped text slot for
 * `getFeedbackHeadingAndCaptionSlots` and `getFeedbackRoundSlots`.
 */
export function getFeedbackLabelSlot(
  context: Readonly<FeedbackSlotContext>,
  path: ReadonlyArray<string | number>,
  text: string,
  shape: FeedbackSlotShape,
): WrappedTextSlot {
  return getStockLabelSlot(
    context.theme,
    "feedback-refinement",
    path,
    text,
    shape.x,
    shape.y,
    shape.width,
    shape.fontSize,
    shape.maxLines,
  );
}

/**
 * Attaches rough-geometry diagnostics (box-first, then shape) for
 * `getFeedbackHeadingAndCaptionSlots` and `getFeedbackRoundSlots`.
 */
export function getFeedbackRoughGeometry(
  context: Readonly<FeedbackSlotContext>,
  neighbors: Readonly<{ box?: TextSlotIdentity; shape?: TextSlotIdentity }>,
): Partial<WrappedTextSlot> {
  if (neighbors.box && context.theme.semantic.sketch.box.roughness) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedGeometryField: "sketch.box",
      unsupportedNeighbors: [neighbors.box],
    };
  }
  if (neighbors.shape && context.theme.semantic.sketch.shape.roughness) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedGeometryField: "sketch.shape",
      unsupportedNeighbors: [neighbors.shape],
    };
  }
  return {};
}

/**
 * Attaches uncertified motion diagnostics when any effective motion curve
 * leaves [0, 1] or is non-finite for `getFeedbackRoundSlots`.
 */
export function getFeedbackMotionGeometry(
  context: Readonly<FeedbackSlotContext>,
  kinds: ReadonlyArray<"travel" | "entrance">,
  neighbor: TextSlotIdentity,
): Partial<WrappedTextSlot> {
  const violatedKind = kinds.find((kind) => {
    const bounds = getChartMotionProgressBounds(context.theme, kind);
    return (
      !Number.isFinite(bounds.minimum) ||
      !Number.isFinite(bounds.maximum) ||
      bounds.minimum < 0 ||
      bounds.maximum > 1
    );
  });
  if (!violatedKind) {
    return {};
  }
  const profile = context.theme.semantic.motion.easingProfile;
  return {
    unsupportedGeometry: "scale-arrive",
    unsupportedGeometryField:
      profile === "authored"
        ? `motion.${violatedKind}.easing`
        : `motion.easingProfiles.${profile}`,
    unsupportedNeighbors: [neighbor],
  };
}
