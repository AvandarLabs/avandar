import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  SURVEILLANCE_BACKFILL_ITEM,
  createBackfillNeighbor,
  getBackfillSlotDiagnostic,
  getBackfillThemeMetrics,
  getBackfillTimelineFromTheme,
} from "../SurveillanceReportingBackfillTextGeometry";
import { getBackfillClearanceRelations } from "./getBackfillClearanceRelations";
import { getBackfillStaticObstacles } from "./getBackfillObstacles";
import { getBackfillTokenSlots } from "./getBackfillTokenSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../SurveillanceReportingBackfill.schema";

type MotionKind = "entrance" | "travel";

type StaticSlotSpec = {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  hasBoxNeighbor: boolean;
  hasShapeNeighbor: boolean;
  motionKinds: readonly MotionKind[];
};

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

const NO_MOTION: readonly MotionKind[] = [];
const ENTRANCE_MOTION: readonly MotionKind[] = ["entrance"];
const TRAVEL_MOTION: readonly MotionKind[] = ["travel"];
const TAB_AND_TOKEN_MOTION: readonly MotionKind[] = ["entrance", "travel"];

function _spec(
  slotId: string,
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  layout: readonly [number, number, number, FitTextSize, number],
  flags: readonly [boolean, boolean, readonly MotionKind[]] = [
    false,
    false,
    NO_MOTION,
  ],
): StaticSlotSpec {
  const [x, y, width, fontSize, maxLines] = layout;
  const [hasBoxNeighbor, hasShapeNeighbor, motionKinds] = flags;
  return {
    slotId,
    fieldPath,
    text,
    x,
    y,
    width,
    fontSize,
    maxLines,
    hasBoxNeighbor,
    hasShapeNeighbor,
    motionKinds,
  };
}

function _buildHeaderSpecs(input: Readonly<Input>): StaticSlotSpec[] {
  const earlier = input.records.filter((record) => {
    return record.firstSnapshot === 0;
  }).length;
  return [
    _spec(
      "copy.context",
      ["copy", "context"],
      input.copy.context,
      [60, 30, 840, 16, 2],
    ),
    _spec(
      "copy.earlier",
      ["copy", "earlier"],
      input.copy.earlier,
      [60, 68, 400, 14, 3],
    ),
    _spec(
      "copy.revised",
      ["copy", "revised"],
      input.copy.revised,
      [500, 68, 400, 14, 3],
    ),
    _spec(
      "snapshots.0.label",
      ["snapshots", 0, "label"],
      input.snapshots[0].label,
      [60, 127, 400, 14, 3],
    ),
    _spec(
      "snapshots.1.label",
      ["snapshots", 1, "label"],
      input.snapshots[1].label,
      [500, 127, 400, 14, 3],
    ),
    _spec(
      "totals.earlier",
      ["records"],
      String(earlier),
      [60, 190, 100, 18, 1],
      [false, true, ENTRANCE_MOTION],
    ),
    _spec(
      "totals.revised",
      ["records"],
      String(input.records.length),
      [500, 190, 100, 18, 1],
      [false, true, ENTRANCE_MOTION],
    ),
    _spec(
      "copy.newReports",
      ["copy", "newReports"],
      input.copy.newReports,
      [60, 225, 560, 12, 2],
      [true, true, TAB_AND_TOKEN_MOTION],
    ),
    _spec(
      "copy.axis",
      ["copy", "axis"],
      input.copy.axis,
      [60, 575, 560, 12, 2],
    ),
    _spec(
      "copy.unit",
      ["copy", "unit"],
      input.copy.unit,
      [670, 548, 230, 12, 4],
    ),
  ];
}

function _buildRecordAndBinSpecs(input: Readonly<Input>): StaticSlotSpec[] {
  const recordSpecs = input.records.flatMap((record, index) => {
    const flags: readonly [boolean, boolean, readonly MotionKind[]] =
      index === 0 ? [false, true, ENTRANCE_MOTION] : [false, false, NO_MOTION];
    const y = 190 + index * 28;
    return [
      _spec(
        `records.${index}.key`,
        ["records", index, "id"],
        String(index + 1),
        [600, y, 24, 12, 1],
        flags,
      ),
      _spec(
        `records.${index}.label`,
        ["records", index, "label"],
        record.label,
        [630, y, 280, 12, 1],
        flags,
      ),
    ];
  });
  const binWidth = 480 / input.eventBins.length;
  const binSpecs = input.eventBins.map((bin, index) => {
    return _spec(
      `eventBins.${index}.label`,
      ["eventBins", index, "label"],
      bin.label,
      [68 + index * binWidth, 505, binWidth - 10, 12, 4],
      [true, false, TRAVEL_MOTION],
    );
  });
  return [...recordSpecs, ...binSpecs];
}

function _buildStaticSlot(
  theme: ResolvedVideoTheme,
  spec: Readonly<StaticSlotSpec>,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SURVEILLANCE_BACKFILL_ITEM,
      spec.fieldPath,
      spec.text,
      spec.x,
      spec.y,
      spec.width,
      spec.fontSize,
      spec.maxLines,
    ),
    slotId: spec.slotId,
  };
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
    ...getBackfillSlotDiagnostic({
      theme,
      boxNeighbor: spec.hasBoxNeighbor
        ? createBackfillNeighbor("backfill.box", "sketch.box")
        : undefined,
      shapeNeighbor: spec.hasShapeNeighbor
        ? createBackfillNeighbor("reporting.tab", "sketch.shape")
        : undefined,
      motionKinds: spec.motionKinds,
      motionNeighbor: spec.motionKinds.length
        ? createBackfillNeighbor("backfill.motion", motionField)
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
 * Declares all header, snapshot, legend, event-bin, and receipt-token text
 * slots for `surveillance-reporting-backfill`.
 */
export function getSurveillanceReportingBackfillTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getBackfillTimelineFromTheme(input, theme);
  const metrics = getBackfillThemeMetrics(theme);
  const staticObstacles = getBackfillStaticObstacles(input, timeline, metrics);
  const staticSlots = [
    ..._buildHeaderSpecs(input),
    ..._buildRecordAndBinSpecs(input),
  ].map((spec) => {
    return _buildStaticSlot(theme, spec, staticObstacles);
  });
  const tokenSlots = getBackfillTokenSlots({ theme, timeline, metrics });
  return withStockTextClearance(
    [...staticSlots, ...tokenSlots],
    getBackfillClearanceRelations(input),
  ).map(_clampClearedSlot);
}
