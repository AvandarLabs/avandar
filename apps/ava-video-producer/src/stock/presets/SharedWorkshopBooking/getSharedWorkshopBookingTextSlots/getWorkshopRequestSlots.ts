import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  SHARED_WORKSHOP_ITEM,
  createWorkshopNeighbor,
  getWorkshopSlotDiagnostic,
  type WorkshopFramePose,
  type WorkshopMotionKind,
  type WorkshopSlotDiagnostic,
} from "../SharedWorkshopBookingTextGeometry";
import {
  clearWorkshopObstacleBands,
  doesWorkshopCategoryContribute,
  doesWorkshopMotionStrictlyTighten,
  type WorkshopObstacle,
} from "./clearWorkshopObstacleBands";
import {
  getWorkshopShiftedPersonObstacles,
  getWorkshopShiftedStripObstacles,
  type WorkshopRequestClearContext,
} from "./getWorkshopShiftedObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SharedWorkshopBooking.schema";

type MovingSlotDiagnosticOptions = {
  slot: Readonly<WrappedTextSlot>;
  theme: ResolvedVideoTheme;
  bands: readonly StockSlotLineBox[];
  baseRect: Readonly<StockTextRectangle>;
  poseCanvasBase: Readonly<StockTextRectangle>;
  allRect: Readonly<StockTextRectangle>;
  obstacles: readonly WorkshopObstacle[];
};

const WORKSHOP_MOTION_KINDS: readonly WorkshopMotionKind[] = [
  "travel",
  "entrance",
  "exit",
];

function _intersectCanvasPoses(
  initial: Readonly<StockTextRectangle>,
  deltas: ReadonlyArray<Readonly<{ deltaX: number; deltaY: number }>>,
): StockTextRectangle {
  return deltas.reduce<StockTextRectangle>((current, { deltaX, deltaY }) => {
    return getIntersectedStockBounds(current, {
      x: STOCK_TEXT_CANVAS.x - deltaX,
      y: STOCK_TEXT_CANVAS.y - deltaY,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, initial);
}

function _getTighteningMotionKinds({
  bands,
  baseRect,
  poseCanvasBase,
  allRect,
  obstacles,
}: Readonly<
  Omit<MovingSlotDiagnosticOptions, "slot" | "theme">
>): WorkshopMotionKind[] {
  return WORKSHOP_MOTION_KINDS.filter((kind) => {
    const startRect = kind === "travel" ? baseRect : poseCanvasBase;
    const withoutKind = clearWorkshopObstacleBands(
      bands,
      startRect,
      obstacles.filter((obstacle) => {
        return !obstacle.motions.some((motionKind) => {
          return motionKind === kind;
        });
      }),
    );
    return doesWorkshopMotionStrictlyTighten(withoutKind, allRect);
  });
}

function _getMovingSlotDiagnostic(
  options: Readonly<MovingSlotDiagnosticOptions>,
): WorkshopSlotDiagnostic | undefined {
  const { slot, theme, bands, poseCanvasBase, allRect, obstacles } = options;
  const boxRect = clearWorkshopObstacleBands(
    bands,
    poseCanvasBase,
    obstacles.filter((obstacle) => {
      return obstacle.kind === "box";
    }),
  );
  const shapeRect = clearWorkshopObstacleBands(
    bands,
    poseCanvasBase,
    obstacles.filter((obstacle) => {
      return obstacle.kind === "shape";
    }),
  );
  const motionKinds = _getTighteningMotionKinds(options);
  return getWorkshopSlotDiagnostic({
    theme,
    boxNeighbor: doesWorkshopCategoryContribute(
      poseCanvasBase,
      allRect,
      boxRect,
    )
      ? createWorkshopNeighbor(slot.slotId, "sketch.box")
      : undefined,
    shapeNeighbor: doesWorkshopCategoryContribute(
      poseCanvasBase,
      allRect,
      shapeRect,
    )
      ? createWorkshopNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor:
      motionKinds.length > 0
        ? createWorkshopNeighbor(slot.slotId, `motion.${motionKinds[0]}.easing`)
        : undefined,
  });
}

function _createLegendRequestSlots(
  theme: ResolvedVideoTheme,
  participant: string,
  index: number,
): WrappedTextSlot[] {
  const rowY = 130 + index * 58;
  return [
    getStockLabelSlot(
      theme,
      SHARED_WORKSHOP_ITEM,
      ["requests", index, "legendNumber"],
      String(index + 1),
      48,
      rowY,
      30,
      14,
      1,
    ),
    getStockLabelSlot(
      theme,
      SHARED_WORKSHOP_ITEM,
      ["requests", index, "participant"],
      participant,
      85,
      rowY,
      245,
      14,
      3,
    ),
  ];
}

function _createOneRequestSlots(
  theme: ResolvedVideoTheme,
  participant: string,
  index: number,
  referencePose: Readonly<WorkshopFramePose["requests"][number]>,
): WrappedTextSlot[] {
  const referencePersonX = referencePose.requestedX + referencePose.width / 2;
  const referencePersonY = referencePose.requestedY - 28;
  const label = String(index + 1);
  return [
    getStockLabelSlot(
      theme,
      SHARED_WORKSHOP_ITEM,
      ["requests", index, "stripNumber"],
      label,
      referencePose.requestedX + 10,
      referencePose.requestedY + 26,
      40,
      16,
      1,
    ),
    ..._createLegendRequestSlots(theme, participant, index),
    getStockLabelSlot(
      theme,
      SHARED_WORKSHOP_ITEM,
      ["requests", index, "personNumber"],
      label,
      referencePersonX - 28,
      referencePersonY - 18,
      20,
      12,
      1,
    ),
  ];
}

/** Declares base legend, participant, strip, and person badge slots. */
export function getWorkshopRequestBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  timeline: readonly WorkshopFramePose[],
): WrappedTextSlot[] {
  return input.requests.flatMap((request, index) => {
    return _createOneRequestSlots(
      theme,
      request.participant,
      index,
      timeline[0].requests[index],
    );
  });
}

function _getBadgePoseDeltas(
  timeline: readonly WorkshopFramePose[],
  index: number,
  badgeKind: "stripNumber" | "personNumber",
): Array<Readonly<{ deltaX: number; deltaY: number }>> {
  const referencePose = timeline[0].requests[index];
  const referencePersonX = referencePose.requestedX + referencePose.width / 2;
  const referencePersonY = referencePose.requestedY - 28;
  return timeline.map((pose) => {
    const current = pose.requests[index];
    return badgeKind === "stripNumber"
      ? {
          deltaX: current.x - referencePose.requestedX,
          deltaY: current.y - referencePose.requestedY,
        }
      : {
          deltaX: current.personX - referencePersonX,
          deltaY: current.personY - referencePersonY,
        };
  });
}

function _getMovingBadgeObstacles(
  context: Readonly<WorkshopRequestClearContext>,
  index: number,
  badgeKind: "stripNumber" | "personNumber",
): WorkshopObstacle[] {
  const referencePose = context.timeline[0].requests[index];
  return badgeKind === "stripNumber"
    ? getWorkshopShiftedStripObstacles(context, index)
    : getWorkshopShiftedPersonObstacles(
        context,
        index,
        referencePose.requestedX + referencePose.width / 2,
        referencePose.requestedY - 28,
      );
}

/** Clears one moving strip-number or person-number slot post-clearance. */
export function clearWorkshopMovingBadgeSlot(
  slot: Readonly<WrappedTextSlot>,
  index: number,
  badgeKind: "stripNumber" | "personNumber",
  context: Readonly<WorkshopRequestClearContext>,
): WrappedTextSlot {
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const poseCanvasBase = _intersectCanvasPoses(
    baseRect,
    _getBadgePoseDeltas(context.timeline, index, badgeKind),
  );
  if (slot.text.trim().length === 0) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(
        poseCanvasBase,
        poseCanvasBase,
      ),
    };
  }
  const bands = getStockSlotLineBounds(slot);
  const obstacles = _getMovingBadgeObstacles(context, index, badgeKind);
  const allRect = clearWorkshopObstacleBands(bands, poseCanvasBase, obstacles);
  const diagnostic = _getMovingSlotDiagnostic({
    slot,
    theme: context.theme,
    bands,
    baseRect,
    poseCanvasBase,
    allRect,
    obstacles,
  });
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ...(diagnostic ?? {}),
  };
}
