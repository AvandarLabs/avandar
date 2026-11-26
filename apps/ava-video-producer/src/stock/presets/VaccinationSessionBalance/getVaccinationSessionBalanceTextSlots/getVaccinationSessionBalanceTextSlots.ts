import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  VACCINATION_SESSION_ITEM,
  createSessionNeighbor,
  getSessionSlotDiagnostic,
  getSessionThemeMetrics,
  getSessionTimelineFromTheme,
} from "../VaccinationSessionBalanceTextGeometry";
import { getSessionClearanceRelations } from "./getSessionClearanceRelations";
import { getSessionOuterObstacles } from "./getSessionObstacles";
import {
  getSessionRecipientSlots,
  getSessionTotalSlots,
} from "./getSessionRecipientAndTotalSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../VaccinationSessionBalance.schema";

type MotionKind = "entrance" | "reveal" | "travel";

type HeadingSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  maxLines: number;
  boxNeighbor?: string;
  shapeNeighbor?: string;
  motionKinds: readonly MotionKind[];
};

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _buildHeadingSpecs(input: Readonly<Input>): HeadingSpec[] {
  return [
    {
      fieldPath: ["sceneLabel"],
      text: input.sceneLabel,
      x: 32,
      y: 35,
      width: 700,
      maxLines: 3,
      motionKinds: [],
    },
    {
      fieldPath: ["copy", "opening"],
      text: input.copy.opening,
      x: 32,
      y: 100,
      width: 210,
      maxLines: 4,
      shapeNeighbor: "carrier.lid",
      motionKinds: ["entrance"],
    },
    {
      fieldPath: ["copy", "administered"],
      text: input.copy.administered,
      x: 290,
      y: 100,
      width: 350,
      maxLines: 3,
      boxNeighbor: "session.frame",
      motionKinds: [],
    },
    {
      fieldPath: ["copy", "remaining"],
      text: input.copy.remaining,
      x: 700,
      y: 120,
      width: 225,
      maxLines: 4,
      shapeNeighbor: "tray.remaining",
      motionKinds: ["travel"],
    },
    {
      fieldPath: ["copy", "discarded"],
      text: input.copy.discarded,
      x: 700,
      y: 325,
      width: 225,
      maxLines: 4,
      shapeNeighbor: "tray.discarded",
      motionKinds: ["travel"],
    },
  ];
}

function _buildHeadingSlot(
  theme: ResolvedVideoTheme,
  spec: Readonly<HeadingSpec>,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const baseSlot = getStockLabelSlot(
    theme,
    VACCINATION_SESSION_ITEM,
    spec.fieldPath,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    12,
    spec.maxLines,
  );
  const motionField =
    spec.motionKinds[0] === "travel"
      ? "motion.travel.easing"
      : "motion.entrance.easing";
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getSessionSlotDiagnostic({
      theme,
      boxNeighbor: spec.boxNeighbor
        ? createSessionNeighbor(spec.boxNeighbor, "sketch.box")
        : undefined,
      shapeNeighbor: spec.shapeNeighbor
        ? createSessionNeighbor(spec.shapeNeighbor, "sketch.shape")
        : undefined,
      motionKinds: spec.motionKinds,
      motionNeighbor: spec.motionKinds.length
        ? createSessionNeighbor("session.motion", motionField)
        : undefined,
    }),
  };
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
 * Declares all heading, recipient, and conditional balancing-total text slots
 * for `vaccination-session-balance`.
 */
export function getVaccinationSessionBalanceTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getSessionTimelineFromTheme(input, theme);
  const metrics = getSessionThemeMetrics(theme);
  const headingObstacles = getSessionOuterObstacles(timeline, metrics, false);
  const headingSlots = _buildHeadingSpecs(input).map((spec) => {
    return _buildHeadingSlot(theme, spec, headingObstacles);
  });
  const recipientSlots = getSessionRecipientSlots(
    input,
    theme,
    timeline,
    metrics,
  );
  const totalSlots = getSessionTotalSlots(input, theme, timeline, metrics);
  return withStockTextClearance(
    [...headingSlots, ...recipientSlots, ...totalSlots],
    getSessionClearanceRelations(input),
  ).map(_clampClearedSlot);
}
