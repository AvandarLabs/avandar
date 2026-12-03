import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  DISCLOSURE_APERTURE_ITEM,
  DISCLOSURE_UNIT_HALF_STROKE,
  createDisclosureNeighbor,
  getDisclosureSlotDiagnostic,
  type DisclosureCopySchedule,
  type DisclosureFramePose,
  type DisclosureThemeMetrics,
} from "../DisclosureApertureTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { Input } from "../DisclosureAperture.schema";

/** Shared theme, schedule, timeline, and caption line boxes for slot build. */
export type DisclosureBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  schedule: readonly DisclosureCopySchedule[];
  timeline: readonly DisclosureFramePose[];
  metrics: Readonly<DisclosureThemeMetrics>;
  captionLineBoxes: readonly StockSlotLineBox[];
};

type CaptionSpec = {
  field: keyof Input["copy"];
  x: number;
  y: number;
  width: number;
};

const STATIC_PANEL_BOXES: readonly StockObstacleBox[] = [
  {
    xMin: 60 - DISCLOSURE_UNIT_HALF_STROKE,
    xMax: 420 + DISCLOSURE_UNIT_HALF_STROKE,
    yMin: 156 - DISCLOSURE_UNIT_HALF_STROKE,
    yMax: 516 + DISCLOSURE_UNIT_HALF_STROKE,
  },
  {
    xMin: 540 - DISCLOSURE_UNIT_HALF_STROKE,
    xMax: 900 + DISCLOSURE_UNIT_HALF_STROKE,
    yMin: 156 - DISCLOSURE_UNIT_HALF_STROKE,
    yMax: 516 + DISCLOSURE_UNIT_HALF_STROKE,
  },
  {
    xMin: 452 - DISCLOSURE_UNIT_HALF_STROKE,
    xMax: 508 + DISCLOSURE_UNIT_HALF_STROKE,
    yMin: 156 - DISCLOSURE_UNIT_HALF_STROKE,
    yMax: 516 + DISCLOSURE_UNIT_HALF_STROKE,
  },
];

function _getCaptionSpecs(input: Readonly<Input>): CaptionSpec[] {
  const sourceX = input.direction === "left-to-right" ? 240 : 720;
  const destinationX = STOCK_TEXT_CANVAS.width - sourceX;
  return [
    { field: "boundary", x: 480, y: 62, width: 700 },
    { field: "source", x: sourceX, y: 108, width: 350 },
    { field: "destination", x: destinationX, y: 108, width: 350 },
    { field: "retain", x: sourceX, y: 542, width: 350 },
    { field: "share", x: destinationX, y: 542, width: 350 },
    { field: "example", x: 480, y: 580, width: 700 },
  ];
}

function _getMountedCopyBoxes(
  timeline: readonly DisclosureFramePose[],
): StockObstacleBox[] {
  return timeline.flatMap((pose) => {
    return pose.copies
      .filter((copy) => {
        return copy.mounted;
      })
      .map((copy) => {
        return {
          xMin: copy.x + 10 - DISCLOSURE_UNIT_HALF_STROKE,
          xMax: copy.x + 350 + DISCLOSURE_UNIT_HALF_STROKE,
          yMin: copy.y - DISCLOSURE_UNIT_HALF_STROKE,
          yMax: copy.y + 64 + DISCLOSURE_UNIT_HALF_STROKE,
        };
      });
  });
}

/** Builds unfinalized base slots for the 6 top and bottom legend captions. */
export function getDisclosureBaseCaptionSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return _getCaptionSpecs(input).map((spec) => {
    return {
      ...getStockLabelSlot(
        theme,
        DISCLOSURE_APERTURE_ITEM,
        ["copy", spec.field],
        input.copy[spec.field],
        spec.x,
        spec.y,
        spec.width,
        14,
        2,
      ),
      anchor: "middle",
    };
  });
}

/** Finalizes the 6 legend caption slots with panel and copy obstacles. */
export function getDisclosureCopySlots(
  context: Readonly<DisclosureBuildContext>,
  baseSlots: readonly WrappedTextSlot[],
): WrappedTextSlot[] {
  const obstacles = [
    ...STATIC_PANEL_BOXES,
    ..._getMountedCopyBoxes(context.timeline),
  ];
  const diagnostic = getDisclosureSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: createDisclosureNeighbor("document.frame", "sketch.box"),
    shapeNeighbor: createDisclosureNeighbor("envelope.flap", "sketch.shape"),
    motionNeighbor: createDisclosureNeighbor(
      "copy.crossing",
      "motion.travel.easing",
    ),
  });
  return baseSlots.map((baseSlot) => {
    return {
      ...baseSlot,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(baseSlot),
        initial: {
          left: STOCK_TEXT_CANVAS.x,
          top: STOCK_TEXT_CANVAS.y,
          right: STOCK_TEXT_CANVAS.width,
          bottom: STOCK_TEXT_CANVAS.height,
        },
        obstacles,
      }),
      ...diagnostic,
    };
  });
}
