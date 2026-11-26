import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  SHARED_WORKSHOP_ITEM,
  createWorkshopNeighbor,
  getWorkshopSlotDiagnostic,
  getWorkshopThemeMetrics,
  getWorkshopTimelineFromTheme,
} from "../SharedWorkshopBookingTextGeometry";
import { getWorkshopClearanceRelations } from "./getWorkshopClearanceRelations";
import { getWorkshopRequestPoseObstacles } from "./getWorkshopObstacleHelpers";
import { getWorkshopRequestSlots } from "./getWorkshopRequestSlots";
import { getWorkshopStaticObstacles } from "./getWorkshopStaticObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../SharedWorkshopBooking.schema";

type StaticSlotSpec = Readonly<{
  path: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  size: FitTextSize;
  maxLines: number;
  diagnostic?: ReturnType<typeof getWorkshopSlotDiagnostic>;
}>;

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _buildClearedSlot(
  theme: ResolvedVideoTheme,
  obstacles: readonly StockObstacleBox[],
  spec: StaticSlotSpec,
): WrappedTextSlot {
  const baseSlot = getStockLabelSlot(
    theme,
    SHARED_WORKSHOP_ITEM,
    spec.path,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    spec.size,
    spec.maxLines,
  );
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...spec.diagnostic,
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

function _getTopCaptionSpecs(input: Readonly<Input>): StaticSlotSpec[] {
  return [
    {
      path: ["labels", "example"],
      text: input.labels.example,
      x: 48,
      y: 40,
      width: 864,
      size: 16,
      maxLines: 2,
    },
    {
      path: ["labels", "requested"],
      text: input.labels.requested,
      x: 390,
      y: 96,
      width: 540,
      size: 14,
      maxLines: 2,
    },
  ];
}

function _getAgreedCaptionSpec(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  hasAnyBooking: boolean,
): StaticSlotSpec {
  return {
    path: ["labels", "agreed"],
    text: input.labels.agreed,
    x: 48,
    y: 304,
    width: 280,
    size: 14,
    maxLines: 3,
    diagnostic: getWorkshopSlotDiagnostic({
      theme,
      shapeNeighbor: createWorkshopNeighbor("machine.body", "sketch.shape"),
      motionKinds:
        hasAnyBooking && input.showUsageTurns ? ["travel"] : undefined,
      motionNeighbor: createWorkshopNeighbor(
        "request.use",
        "motion.travel.easing",
      ),
    }),
  };
}

function _getBottomCaptionSpecs(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): StaticSlotSpec[] {
  const hasUnresolved = input.requests.some((request) => {
    return request.agreedSlotId === null;
  });
  const hasAnyBooking = input.requests.some((request) => {
    return request.agreedSlotId !== null;
  });
  const agreedSpec = _getAgreedCaptionSpec(input, theme, hasAnyBooking);
  if (!hasUnresolved) {
    return [agreedSpec];
  }
  return [
    agreedSpec,
    {
      path: ["labels", "unresolved"],
      text: input.labels.unresolved,
      x: 390,
      y: 360,
      width: 540,
      size: 14,
      maxLines: 2,
      diagnostic: getWorkshopSlotDiagnostic({
        theme,
        boxNeighbor: createWorkshopNeighbor("request.strip", "sketch.box"),
        shapeNeighbor: createWorkshopNeighbor("agreed.guide", "sketch.shape"),
        motionKinds: hasAnyBooking ? ["travel"] : undefined,
        motionNeighbor: createWorkshopNeighbor(
          "request.motion",
          "motion.travel.easing",
        ),
      }),
    },
  ];
}

function _getRulerAndMachineSpecs(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): StaticSlotSpec[] {
  const slotWidth = 540 / input.timeSlots.length;
  const rulerDiag = getWorkshopSlotDiagnostic({
    theme,
    shapeNeighbor: createWorkshopNeighbor("timeRuler.bracket", "sketch.shape"),
  });
  const machineDiag = getWorkshopSlotDiagnostic({
    theme,
    shapeNeighbor: createWorkshopNeighbor("machine.table", "sketch.shape"),
  });
  return [
    ...input.timeSlots.map((slot, index): StaticSlotSpec => {
      return {
        path: ["timeSlots", index, "label"],
        text: slot.label,
        x: 395 + index * slotWidth,
        y: 515,
        width: slotWidth - 15,
        size: 12,
        maxLines: 5,
        diagnostic: rulerDiag,
      };
    }),
    {
      path: ["machine", "label"],
      text: input.machine.label,
      x: 48,
      y: 535,
      width: 280,
      size: 14,
      maxLines: 3,
      diagnostic: machineDiag,
    },
  ];
}

/**
 * Declares caption, time-ruler, machine, legend, and moving request/person
 * badge text slots for `shared-workshop-booking`.
 */
export function getSharedWorkshopBookingTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getWorkshopTimelineFromTheme(input, theme);
  const metrics = getWorkshopThemeMetrics(theme);
  const staticObstacles = getWorkshopStaticObstacles(input, metrics);
  const allDynamicObstacles = timeline.flatMap((pose) => {
    return pose.requests.flatMap((reqPose) => {
      return getWorkshopRequestPoseObstacles(reqPose, metrics, true);
    });
  });
  const sceneObstacles = [...staticObstacles, ...allDynamicObstacles];
  const staticSpecs = [
    ..._getTopCaptionSpecs(input),
    ..._getBottomCaptionSpecs(input, theme),
    ..._getRulerAndMachineSpecs(input, theme),
  ];
  const slots = [
    ...staticSpecs.map((spec) => {
      return _buildClearedSlot(theme, sceneObstacles, spec);
    }),
    ...getWorkshopRequestSlots({
      input,
      theme,
      timeline,
      metrics,
      staticObstacles,
      allDynamicObstacles,
    }),
  ];
  return withStockTextClearance(
    slots,
    getWorkshopClearanceRelations(input),
  ).map(_clampClearedSlot);
}
