import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  PARCEL_SETBACK_ITEM,
  createParcelNeighbor,
  getParcelSlotDiagnostic,
  getParcelThemeMetrics,
  getParcelTimelineFromTheme,
  type ParcelFramePose,
  type ParcelThemeMetrics,
} from "../ParcelSetbackInsetTextGeometry";
import { getParcelClearanceRelations } from "./getParcelClearanceRelations";
import { getParcelObstacleBoxes } from "./getParcelObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../ParcelSetbackInset.schema";

type ParcelBuildContext = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  timeline: readonly ParcelFramePose[];
  metrics: Readonly<ParcelThemeMetrics>;
};

type ParcelSlotSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  hasBoxNeighbor: boolean;
  hasShapeNeighbor: boolean;
};

function _spec(
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  geometry: readonly [number, number, number, FitTextSize, number],
  hasBoxNeighbor: boolean,
  hasShapeNeighbor: boolean,
): ParcelSlotSpec {
  const [x, y, width, fontSize, maxLines] = geometry;
  return {
    fieldPath,
    text,
    x,
    y,
    width,
    fontSize,
    maxLines,
    hasBoxNeighbor,
    hasShapeNeighbor,
  };
}

function _getCopySpecs(input: Readonly<Input>): ParcelSlotSpec[] {
  return [
    _spec(
      ["copy", "context"],
      input.copy.context,
      [40, 36, 880, 18, 2],
      true,
      true,
    ),
    _spec(
      ["copy", "parcel"],
      input.copy.parcel,
      [40, 84, 290, 12, 3],
      true,
      true,
    ),
    _spec(
      ["copy", "envelope"],
      input.copy.envelope,
      [350, 84, 290, 12, 3],
      true,
      true,
    ),
    _spec(
      ["copy", "clearance"],
      input.copy.clearance,
      [660, 84, 290, 12, 3],
      false,
      false,
    ),
    _spec(
      ["structure", "label"],
      input.structure.label,
      [40, 490, 420, 12, 1],
      true,
      true,
    ),
    _spec(
      ["setback"],
      String(input.setback),
      [660, 138, 280, 14, 1],
      false,
      false,
    ),
    _spec(["copy", "unit"], input.copy.unit, [40, 584, 880, 12, 1], true, true),
    ...(input.showDimensions
      ? [
          _spec(
            ["structure", "dimensions"],
            `${input.structure.width} × ${input.structure.height}`,
            [40, 520, 500, 12, 2],
            true,
            true,
          ),
        ]
      : []),
  ];
}

function _getLedgerSpecs(input: Readonly<Input>): ParcelSlotSpec[] {
  return input.parcels.flatMap((parcel, index) => {
    const width = Math.max(0, parcel.width - 2 * input.setback);
    const height = Math.max(0, parcel.height - 2 * input.setback);
    const y = 162 + index * 140;
    return [
      _spec(
        ["parcels", index, "label"],
        parcel.label,
        [640, y, 290, 12, 1],
        false,
        true,
      ),
      ...(input.showDimensions
        ? [
            _spec(
              ["parcels", index, "originalDimensions"],
              `${parcel.width} × ${parcel.height}`,
              [640, y + 24, 290, 12, 2],
              false,
              true,
            ),
            _spec(
              ["parcels", index, "insetDimensions"],
              `${width} × ${height}`,
              [640, y + 58, 290, 12, 2],
              false,
              true,
            ),
          ]
        : []),
      ...(width === 0 || height === 0
        ? [
            _spec(
              ["parcels", index, "empty"],
              input.copy.empty,
              [640, y + 92, 290, 12, 3],
              false,
              true,
            ),
          ]
        : []),
    ];
  });
}

function _buildClearedSlot(
  context: Readonly<ParcelBuildContext>,
  spec: Readonly<ParcelSlotSpec>,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const baseSlot = getStockLabelSlot(
    theme,
    PARCEL_SETBACK_ITEM,
    spec.fieldPath,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    spec.fontSize,
    spec.maxLines,
  );
  const bands = getStockSlotLineBounds(baseSlot);
  const obstacles = getParcelObstacleBoxes({ input, timeline, metrics, bands });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands,
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
    ...getParcelSlotDiagnostic({
      theme,
      boxNeighbor: spec.hasBoxNeighbor
        ? createParcelNeighbor("parcel.rectangles", "sketch.box")
        : undefined,
      shapeNeighbor: spec.hasShapeNeighbor
        ? createParcelNeighbor("parcel.guides", "sketch.shape")
        : undefined,
      motionNeighbor: createParcelNeighbor(
        "parcel.motion",
        "motion.travel.easing",
      ),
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
 * Declares copy, structure, setback, and per-parcel ledger text slots for
 * `parcel-setback-inset` across all 180 frames of parcel inset and footprint
 * motion.
 */
export function getParcelSetbackInsetTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: ParcelBuildContext = {
    input,
    theme,
    timeline: getParcelTimelineFromTheme(input, theme),
    metrics: getParcelThemeMetrics(theme),
  };
  const specs = [..._getCopySpecs(input), ..._getLedgerSpecs(input)];
  const slots = specs.map((spec) => {
    return _buildClearedSlot(context, spec);
  });
  return withStockTextClearance(slots, getParcelClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
