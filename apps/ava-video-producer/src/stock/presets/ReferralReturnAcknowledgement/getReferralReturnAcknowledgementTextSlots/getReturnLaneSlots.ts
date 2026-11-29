import { valNotEq } from "@avandar/utils";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  createReturnNeighbor,
  getReturnSlotDiagnostic,
  type ReturnFramePose,
  type ReturnMotionKind,
  type ReturnObstacle,
  type ReturnThemeMetrics,
} from "../ReferralReturnAcknowledgementTextGeometry";
import {
  clearReturnObstacleBands,
  doesReturnCategoryContribute,
  doesReturnMotionStrictlyTighten,
} from "./clearReturnObstacleBands";
import {
  getReturnCaptionObstaclesAcrossPoses,
  getReturnPersonObstaclesAcrossPoses,
} from "./getReturnLaneObstacles";
import {
  createReturnBaseSlot,
  getReturnSlotLineBands,
  isBlankReturnSlot,
} from "./getReturnSlotHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { Input } from "../ReferralReturnAcknowledgement.schema";

/** Shared context for Referral Return Acknowledgement lane slot clearing. */
export type ReturnLaneContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  metrics: ReturnThemeMetrics;
  timeline: readonly ReturnFramePose[];
};

type ReturnDiagnosticInput = Readonly<{
  slot: WrappedTextSlot;
  baseRect: StockTextRectangle;
  allRect: StockTextRectangle;
  bands: readonly StockSlotLineBox[];
  obstacles: readonly ReturnObstacle[];
  ownMotions: readonly ReturnMotionKind[];
  theme: ResolvedVideoTheme;
}>;

function _hasMotionKind(
  motions: readonly ReturnMotionKind[],
  target: ReturnMotionKind,
): boolean {
  return motions.some((kind) => {
    return kind === target;
  });
}

function _getPersonPoseCanvasBase(
  baseRect: Readonly<StockTextRectangle>,
  index: number,
  timeline: readonly ReturnFramePose[],
): StockTextRectangle {
  return timeline.reduce<StockTextRectangle>((bounds, pose) => {
    const deltaX = pose.lanes[index].x - 180;
    return getIntersectedStockBounds(bounds, {
      x: STOCK_TEXT_CANVAS.x - deltaX,
      y: STOCK_TEXT_CANVAS.y,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, baseRect);
}

function _getMotionKindsForSlot(
  input: ReturnDiagnosticInput,
): ReturnMotionKind[] {
  const withoutTravel = clearReturnObstacleBands(
    input.bands,
    input.baseRect,
    input.obstacles.filter((item) => {
      return !_hasMotionKind(item.motions, "travel");
    }),
  );
  const hasTravel =
    _hasMotionKind(input.ownMotions, "travel") ||
    doesReturnMotionStrictlyTighten(withoutTravel, input.allRect);
  return [
    ...input.ownMotions.filter(valNotEq("travel")),
    ...(hasTravel ? (["travel"] as const) : []),
  ];
}

function _getReturnCategoryRect(
  input: ReturnDiagnosticInput,
  kind: "box" | "shape",
): StockTextRectangle {
  return clearReturnObstacleBands(
    input.bands,
    input.baseRect,
    input.obstacles.filter((item) => {
      return item.kind === kind;
    }),
  );
}

function _applyReturnDiagnostics(
  input: ReturnDiagnosticInput,
): WrappedTextSlot {
  const { slot, baseRect, allRect, theme } = input;
  const boxRect = _getReturnCategoryRect(input, "box");
  const shapeRect = _getReturnCategoryRect(input, "shape");
  const motionKinds = _getMotionKindsForSlot(input);
  const diagnostic = getReturnSlotDiagnostic({
    theme,
    boxNeighbor: doesReturnCategoryContribute(baseRect, allRect, boxRect)
      ? createReturnNeighbor(slot.slotId, "sketch.box")
      : undefined,
    shapeNeighbor: doesReturnCategoryContribute(baseRect, allRect, shapeRect)
      ? createReturnNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor:
      motionKinds.length > 0
        ? createReturnNeighbor(slot.slotId, `motion.${motionKinds[0]}.easing`)
        : undefined,
  });
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ...(diagnostic ?? {}),
  };
}

function _createLaneCaptionBaseSlot(
  index: number,
  laneY: number,
  context: Readonly<ReturnLaneContext>,
): WrappedTextSlot {
  const seenTexts = [
    ...new Set(
      context.timeline.map((pose) => {
        return context.input.copy[pose.lanes[index].state];
      }),
    ),
  ];
  return createReturnBaseSlot(
    {
      fieldPath: ["referrals", index, "stateCaption"],
      text: seenTexts[0],
      envelopeTexts: seenTexts.length > 1 ? seenTexts : undefined,
      x: 370,
      y: laneY - 12,
      width: 220,
      fontSize: 12,
      maxLines: 4,
      breakLongWords: true,
    },
    context.theme,
  );
}

function _clampBlankSlot(
  slot: Readonly<WrappedTextSlot>,
  baseRect: Readonly<StockTextRectangle>,
): WrappedTextSlot {
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(baseRect, baseRect),
  };
}

/** Declares un-cleared person labels and optional state captions for lanes. */
export function getReturnLaneBaseSlots(
  context: Readonly<ReturnLaneContext>,
): WrappedTextSlot[] {
  return context.input.referrals.flatMap((referral, index) => {
    const laneY = 162 + index * (context.input.showLedger ? 58 : 72);
    const personBase = createReturnBaseSlot(
      {
        fieldPath: ["referrals", index, "personLabel"],
        text: referral.personLabel,
        x: 202,
        y: laneY - 5,
        width: 145,
        fontSize: 12,
        maxLines: 3,
        breakLongWords: true,
      },
      context.theme,
    );
    return context.input.showLedger
      ? [personBase]
      : [personBase, _createLaneCaptionBaseSlot(index, laneY, context)];
  });
}

/** Clears one person-label slot post-clearance across all 180 lane poses. */
export function clearReturnPersonSlot(
  slot: Readonly<WrappedTextSlot>,
  index: number,
  staticPeerBands: readonly StockSlotLineBox[],
  context: Readonly<ReturnLaneContext>,
): WrappedTextSlot {
  const poseCanvasBase = _getPersonPoseCanvasBase(
    slot.availableBounds ?? STOCK_TEXT_CANVAS,
    index,
    context.timeline,
  );
  if (isBlankReturnSlot(slot)) {
    return _clampBlankSlot(slot, poseCanvasBase);
  }
  const restBands = getReturnSlotLineBands(slot);
  const obstacles = getReturnPersonObstaclesAcrossPoses(
    index,
    context.input.showLedger,
    context.metrics.personHalf,
    staticPeerBands,
    context.timeline,
  );
  const allRect = clearReturnObstacleBands(
    restBands,
    poseCanvasBase,
    obstacles,
  );
  const ownMotions: ReturnMotionKind[] = context.input.referrals[index].attended
    ? ["reveal", "travel"]
    : ["reveal"];
  return _applyReturnDiagnostics({
    slot,
    baseRect: poseCanvasBase,
    allRect,
    bands: restBands,
    obstacles,
    ownMotions,
    theme: context.theme,
  });
}

/** Clears one state-caption slot post-clearance against static and lane art. */
export function clearReturnStateCaptionSlot(
  slot: Readonly<WrappedTextSlot>,
  index: number,
  personLabelBands: readonly StockSlotLineBox[],
  context: Readonly<ReturnLaneContext>,
): WrappedTextSlot {
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  if (isBlankReturnSlot(slot)) {
    return _clampBlankSlot(slot, baseRect);
  }
  const captionBands = getReturnSlotLineBands(slot);
  const obstacles = getReturnCaptionObstaclesAcrossPoses(
    index,
    162 + index * 72,
    context.metrics.personHalf,
    personLabelBands,
    context.timeline,
  );
  return _applyReturnDiagnostics({
    slot,
    baseRect,
    allRect: clearReturnObstacleBands(captionBands, baseRect, obstacles),
    bands: captionBands,
    obstacles,
    ownMotions: ["reveal"],
    theme: context.theme,
  });
}

/** Clears one stationary header or ledger slot with differential checks. */
export function clearReturnStaticSlot(
  slot: Readonly<WrappedTextSlot>,
  theme: ResolvedVideoTheme,
  obstacles: readonly ReturnObstacle[],
): WrappedTextSlot {
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  if (isBlankReturnSlot(slot)) {
    return _clampBlankSlot(slot, baseRect);
  }
  const bands = getReturnSlotLineBands(slot);
  return _applyReturnDiagnostics({
    slot,
    baseRect,
    allRect: clearReturnObstacleBands(bands, baseRect, obstacles),
    bands,
    obstacles,
    ownMotions: ["reveal"],
    theme,
  });
}
