import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  UNCERTAINTY_UNFOLD_ITEM,
  createUncertaintyNeighbor,
  getUncertaintyAxisPositions,
  getUncertaintyThemeMetrics,
  getUncertaintyTimelineFromTheme,
  type UncertaintyFramePose,
} from "../UncertaintyUnfoldTextGeometry";
import { getUncertaintyClearanceRelations } from "./getUncertaintyClearanceRelations";
import {
  finalizeUncertaintySlot,
  getUncertaintyBottomSlots,
  getUncertaintyTopSlots,
  type UncertaintyBuildContext,
} from "./getUncertaintyCopySlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../UncertaintyUnfold.schema";

const AXIS_SPECS = [
  { key: "min", x: 100, anchor: "start" },
  { key: "max", x: 860, anchor: "end" },
] as const;

const VALUE_SPECS = [
  { key: "lower", x: 100, anchor: "start" },
  { key: "point", x: 480, anchor: "middle" },
  { key: "upper", x: 860, anchor: "end" },
] as const;

function _isIntro(pose: Readonly<UncertaintyFramePose>): boolean {
  return pose.introVisible;
}

function _isUnfold(pose: Readonly<UncertaintyFramePose>): boolean {
  return pose.introVisible && pose.unfold > 0;
}

function _getAxisSlots(
  context: Readonly<UncertaintyBuildContext>,
): WrappedTextSlot[] {
  const bandNeighbor = createUncertaintyNeighbor("interval.band", "sketch.box");
  const rulerNeighbor = createUncertaintyNeighbor("axis.ruler", "sketch.shape");
  return AXIS_SPECS.map(({ key, x, anchor }) => {
    return finalizeUncertaintySlot(context, {
      baseSlot: {
        ...getStockLabelSlot(
          context.theme,
          UNCERTAINTY_UNFOLD_ITEM,
          ["axis", key],
          String(context.input.axis[key]),
          x,
          238,
          200,
          12,
          2,
        ),
        anchor,
      },
      isVisible: _isIntro,
      boxNeighbor: bandNeighbor,
      shapeNeighbor: rulerNeighbor,
    });
  });
}

function _getValueSlots(
  context: Readonly<UncertaintyBuildContext>,
): WrappedTextSlot[] {
  if (!context.input.showValues) {
    return [];
  }
  const bandNeighbor = createUncertaintyNeighbor("interval.band", "sketch.box");
  const leadersNeighbor = createUncertaintyNeighbor(
    "values.leaders",
    "sketch.shape",
  );
  return VALUE_SPECS.map(({ key, x, anchor }) => {
    return finalizeUncertaintySlot(context, {
      baseSlot: {
        ...getStockLabelSlot(
          context.theme,
          UNCERTAINTY_UNFOLD_ITEM,
          ["estimate", key],
          String(context.input.estimate[key]),
          x,
          384,
          228,
          12,
          2,
        ),
        anchor,
      },
      isVisible: _isUnfold,
      boxNeighbor: bandNeighbor,
      shapeNeighbor: leadersNeighbor,
    });
  });
}

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
}

/**
 * Declares context, estimate, optional reference, axis bounds, optional values,
 * unit, interval label, and interpretation slots for `uncertainty-unfold`.
 */
export function getUncertaintyUnfoldTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const positions = getUncertaintyAxisPositions(input);
  const context: UncertaintyBuildContext = {
    input,
    theme,
    positions,
    timeline: getUncertaintyTimelineFromTheme(positions, theme),
    metrics: getUncertaintyThemeMetrics(theme),
  };
  const slots = [
    ...getUncertaintyTopSlots(context),
    ..._getAxisSlots(context),
    ..._getValueSlots(context),
    ...getUncertaintyBottomSlots(context),
  ];
  return withStockTextClearance(
    slots,
    getUncertaintyClearanceRelations(input),
  ).map(_clampClearedSlot);
}
