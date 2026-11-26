import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  createReturnNeighbor,
  getReturnSlotDiagnostic,
  getReturnThemeMetrics,
  getReturnTimelineFromTheme,
  type ReturnFramePose,
  type ReturnThemeMetrics,
} from "../ReferralReturnAcknowledgementTextGeometry";
import { getReturnClearanceRelations } from "./getReturnClearanceRelations";
import { getReturnLaneSlots } from "./getReturnLaneSlots";
import { getReturnLedgerSlots } from "./getReturnLedgerSlots";
import {
  createReturnBaseSlot,
  getReturnPersonObstacle,
  getReturnSlipObstacle,
  getReturnSlotLineBands,
  RETURN_BRACKET_OBSTACLES,
  returnRectangleToEdges,
} from "./getReturnSlotHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ReferralReturnAcknowledgement.schema";

type ReturnSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _getHeaderLaneObstacles(
  timeline: readonly ReturnFramePose[],
  metrics: Readonly<ReturnThemeMetrics>,
): StockObstacleBox[] {
  const firstFrame = timeline[0].lanes[0];
  const lastFrame = timeline[timeline.length - 1].lanes[0];
  return [
    getReturnPersonObstacle(
      firstFrame.x,
      firstFrame.y,
      false,
      metrics.personHalf,
    ),
    getReturnSlipObstacle(firstFrame.x, firstFrame.y),
    getReturnPersonObstacle(
      lastFrame.x,
      lastFrame.y,
      false,
      metrics.personHalf,
    ),
    getReturnSlipObstacle(lastFrame.x, lastFrame.y),
  ];
}

function _getClearedHeaderSlot(
  slot: WrappedTextSlot,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  return {
    ...slot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getReturnSlotLineBands(slot),
      initial: returnRectangleToEdges(STOCK_TEXT_CANVAS),
      obstacles,
    }),
  };
}

function _createSceneLabelSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  return _getClearedHeaderSlot(
    createReturnBaseSlot(
      {
        fieldPath: ["sceneLabel"],
        text: input.sceneLabel,
        x: 50,
        y: 38,
        width: 850,
        fontSize: 14,
        maxLines: 2,
        breakLongWords: true,
      },
      theme,
      getReturnSlotDiagnostic({
        theme,
        shapeNeighbor: createReturnNeighbor(
          "services.brackets",
          "sketch.shape",
        ),
        motionKinds: ["reveal"],
        motionNeighbor: createReturnNeighbor(
          "root.reveal",
          "motion.reveal.easing",
        ),
      }),
    ),
    RETURN_BRACKET_OBSTACLES,
  );
}

function _createServiceSlot(
  options: Readonly<{
    field: "referring" | "receiving";
    text: string;
    x: number;
    width: number;
    hasBoxNeighbor: boolean;
    hasTravelMotion: boolean;
  }>,
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  return _getClearedHeaderSlot(
    createReturnBaseSlot(
      {
        fieldPath: ["services", options.field],
        text: options.text,
        x: options.x,
        y: 95,
        width: options.width,
        fontSize: 16,
        maxLines: 3,
        breakLongWords: true,
      },
      theme,
      getReturnSlotDiagnostic({
        theme,
        boxNeighbor: options.hasBoxNeighbor
          ? createReturnNeighbor("referrals.0.slip", "sketch.box")
          : undefined,
        shapeNeighbor: createReturnNeighbor(
          "services.brackets",
          "sketch.shape",
        ),
        motionKinds: options.hasTravelMotion
          ? ["reveal", "travel"]
          : ["reveal"],
        motionNeighbor: createReturnNeighbor(
          "root.reveal",
          "motion.reveal.easing",
        ),
      }),
    ),
    obstacles,
  );
}

function _getHeaderSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<ReturnThemeMetrics>,
  timeline: readonly ReturnFramePose[],
): WrappedTextSlot[] {
  const serviceObstacles = [
    ...RETURN_BRACKET_OBSTACLES,
    ..._getHeaderLaneObstacles(timeline, metrics),
  ];
  return [
    _createSceneLabelSlot(input, theme),
    _createServiceSlot(
      {
        field: "referring",
        text: input.services.referring,
        x: 85,
        width: 230,
        hasBoxNeighbor: true,
        hasTravelMotion: false,
      },
      theme,
      serviceObstacles,
    ),
    _createServiceSlot(
      {
        field: "receiving",
        text: input.services.receiving,
        x: 600,
        width: 275,
        hasBoxNeighbor: input.referrals[0].attended,
        hasTravelMotion: input.referrals[0].attended,
      },
      theme,
      serviceObstacles,
    ),
  ];
}

function _clampClearedSlot(slot: TextSlot): TextSlot {
  if (!slot.availableBounds) {
    return slot;
  }
  const clamped: StockTextRectangle = getIntersectedStockBounds(
    slot.availableBounds,
    slot.availableBounds,
  );
  return { ...slot, availableBounds: clamped };
}

/**
 * Declares every painted text slot in `referral-return-acknowledgement` from
 * authored input and resolved theme tokens without React or motion hooks.
 */
export function getReferralReturnAcknowledgementTextSlots({
  input,
  theme,
}: Readonly<ReturnSlotsOptions>): TextSlot[] {
  const metrics = getReturnThemeMetrics(theme);
  const timeline = getReturnTimelineFromTheme(input, theme);
  const rawSlots = [
    ..._getHeaderSlots(input, theme, metrics, timeline),
    ...getReturnLaneSlots({ input, theme, metrics, timeline }),
    ...getReturnLedgerSlots(input, theme),
  ];
  return withStockTextClearance(
    rawSlots,
    getReturnClearanceRelations(input),
  ).map(_clampClearedSlot);
}
