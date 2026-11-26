import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  SHARED_WORKSHOP_ITEM,
  createWorkshopNeighbor,
  getWorkshopSlotDiagnostic,
  type WorkshopMotionKind,
  type WorkshopSlotDiagnostic,
} from "../SharedWorkshopBookingTextGeometry";
import {
  clearWorkshopObstacleBands,
  doesWorkshopCategoryContribute,
  doesWorkshopMotionStrictlyTighten,
  type WorkshopObstacle,
} from "./clearWorkshopObstacleBands";
import { getWorkshopClearanceRelations } from "./getWorkshopClearanceRelations";
import {
  clearWorkshopMovingBadgeSlot,
  getWorkshopRequestBaseSlots,
} from "./getWorkshopRequestSlots";
import { createWorkshopClearEnvironment } from "./getWorkshopShiftedObstacles";
import { getWorkshopTimelineFromTheme } from "./getWorkshopTimelineFromTheme";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../SharedWorkshopBooking.schema";

type StaticSlotTuple = readonly [
  ReadonlyArray<string | number>,
  string,
  number,
  number,
  number,
  FitTextSize,
  number,
];

const WORKSHOP_MOTION_KINDS: readonly WorkshopMotionKind[] = [
  "travel",
  "entrance",
  "exit",
];

function _getStaticSlotTuples(input: Readonly<Input>): StaticSlotTuple[] {
  const hasUnresolved = input.requests.some((request) => {
    return request.agreedSlotId === null;
  });
  const slotWidth = 540 / input.timeSlots.length;
  return [
    [["labels", "example"], input.labels.example, 48, 40, 864, 16, 2],
    [["labels", "requested"], input.labels.requested, 390, 96, 540, 14, 2],
    [["labels", "agreed"], input.labels.agreed, 48, 304, 280, 14, 3],
    ...(hasUnresolved
      ? [
          [
            ["labels", "unresolved"],
            input.labels.unresolved,
            390,
            360,
            540,
            14,
            2,
          ] as StaticSlotTuple,
        ]
      : []),
    ...input.timeSlots.map((slot, index): StaticSlotTuple => {
      return [
        ["timeSlots", index, "label"],
        slot.label,
        395 + index * slotWidth,
        515,
        slotWidth - 15,
        12,
        5,
      ];
    }),
    [["machine", "label"], input.machine.label, 48, 535, 280, 14, 3],
  ];
}

function _getStaticBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return _getStaticSlotTuples(input).map(
    ([path, text, x, y, width, size, maxLines]) => {
      return getStockLabelSlot(
        theme,
        SHARED_WORKSHOP_ITEM,
        path,
        text,
        x,
        y,
        width,
        size,
        maxLines,
      );
    },
  );
}

function _getStaticTighteningMotions(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly WorkshopObstacle[],
): WorkshopMotionKind[] {
  return WORKSHOP_MOTION_KINDS.filter((kind) => {
    const withoutKind = clearWorkshopObstacleBands(
      bands,
      baseRect,
      obstacles.filter((obstacle) => {
        return !obstacle.motions.some((motionKind) => {
          return motionKind === kind;
        });
      }),
    );
    return doesWorkshopMotionStrictlyTighten(withoutKind, allRect);
  });
}

function _getStaticSlotDiagnostic(
  slot: Readonly<WrappedTextSlot>,
  theme: ResolvedVideoTheme,
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly WorkshopObstacle[],
): WorkshopSlotDiagnostic | undefined {
  const byKind = (kind: "box" | "shape") => {
    return obstacles.filter((obstacle) => {
      return obstacle.kind === kind;
    });
  };
  const boxRect = clearWorkshopObstacleBands(bands, baseRect, byKind("box"));
  const shapeRect = clearWorkshopObstacleBands(
    bands,
    baseRect,
    byKind("shape"),
  );
  const motionKinds = _getStaticTighteningMotions(
    bands,
    baseRect,
    allRect,
    obstacles,
  );
  return getWorkshopSlotDiagnostic({
    theme,
    boxNeighbor: doesWorkshopCategoryContribute(baseRect, allRect, boxRect)
      ? createWorkshopNeighbor(slot.slotId, "sketch.box")
      : undefined,
    shapeNeighbor: doesWorkshopCategoryContribute(baseRect, allRect, shapeRect)
      ? createWorkshopNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor:
      motionKinds.length > 0
        ? createWorkshopNeighbor(slot.slotId, `motion.${motionKinds[0]}.easing`)
        : undefined,
  });
}

function _clearStaticWorkshopSlot(
  slot: Readonly<WrappedTextSlot>,
  theme: ResolvedVideoTheme,
  obstacles: readonly WorkshopObstacle[],
): WrappedTextSlot {
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  if (slot.text.trim().length === 0) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(baseRect, baseRect),
    };
  }
  const bands = getStockSlotLineBounds(slot);
  const allRect = clearWorkshopObstacleBands(bands, baseRect, obstacles);
  const diagnostic = _getStaticSlotDiagnostic(
    slot,
    theme,
    bands,
    baseRect,
    allRect,
    obstacles,
  );
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ...(diagnostic ?? {}),
  };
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
  const requestBaseSlots = getWorkshopRequestBaseSlots(input, theme, timeline);
  const baseSlots = [..._getStaticBaseSlots(input, theme), ...requestBaseSlots];
  const { sceneObstacles, requestContext } = createWorkshopClearEnvironment(
    input,
    theme,
    baseSlots,
    requestBaseSlots,
    timeline,
  );
  return withStockTextClearance(
    baseSlots,
    getWorkshopClearanceRelations(input),
  ).map((slot) => {
    const [group, rawIndex, field] = slot.fieldPath;
    if (
      group === "requests" &&
      typeof rawIndex === "number" &&
      (field === "stripNumber" || field === "personNumber")
    ) {
      return clearWorkshopMovingBadgeSlot(
        slot as WrappedTextSlot,
        rawIndex,
        field,
        requestContext,
      );
    }
    return _clearStaticWorkshopSlot(
      slot as WrappedTextSlot,
      theme,
      sceneObstacles,
    );
  });
}
