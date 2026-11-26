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
  type ParcelMotionKind,
  type ParcelObstacle,
  type ParcelSlotDiagnostic,
} from "../ParcelSetbackInsetTextGeometry";
import {
  clearParcelObstacleBands,
  doesParcelCategoryContribute,
  doesParcelMotionStrictlyTighten,
} from "./clearParcelObstacleBands";
import { getParcelClearanceRelations } from "./getParcelClearanceRelations";
import { getParcelObstacleBoxes } from "./getParcelObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../ParcelSetbackInset.schema";

type ParcelSlotSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
};

type ParcelDiagContext = Readonly<{
  slot: WrappedTextSlot;
  theme: ResolvedVideoTheme;
  bands: ReturnType<typeof getStockSlotLineBounds>;
  baseRect: StockTextRectangle;
  allRect: StockTextRectangle;
  obstacles: readonly ParcelObstacle[];
}>;

const MOTION_KINDS: readonly ParcelMotionKind[] = ["travel", "reveal"];

function _createSpec(
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  geometry: readonly [number, number, number, FitTextSize, number],
): ParcelSlotSpec {
  const [x, y, width, fontSize, maxLines] = geometry;
  return { fieldPath, text, x, y, width, fontSize, maxLines };
}

function _getHeaderSpecs(input: Readonly<Input>): ParcelSlotSpec[] {
  return [
    _createSpec(["copy", "context"], input.copy.context, [40, 36, 880, 18, 2]),
    _createSpec(["copy", "parcel"], input.copy.parcel, [40, 84, 290, 12, 3]),
    _createSpec(
      ["copy", "envelope"],
      input.copy.envelope,
      [350, 84, 290, 12, 3],
    ),
    _createSpec(
      ["copy", "clearance"],
      input.copy.clearance,
      [660, 84, 290, 12, 3],
    ),
  ];
}

function _getFooterSpecs(input: Readonly<Input>): ParcelSlotSpec[] {
  return [
    _createSpec(
      ["structure", "label"],
      input.structure.label,
      [40, 490, 420, 12, 1],
    ),
    _createSpec(["setback"], String(input.setback), [660, 138, 280, 14, 1]),
    _createSpec(["copy", "unit"], input.copy.unit, [40, 584, 880, 12, 1]),
    ...(input.showDimensions
      ? [
          _createSpec(
            ["structure", "dimensions"],
            `${input.structure.width} × ${input.structure.height}`,
            [40, 520, 500, 12, 2],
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
      _createSpec(["parcels", index, "label"], parcel.label, [
        640,
        y,
        290,
        12,
        1,
      ]),
      ...(input.showDimensions
        ? [
            _createSpec(
              ["parcels", index, "originalDimensions"],
              `${parcel.width} × ${parcel.height}`,
              [640, y + 24, 290, 12, 2],
            ),
            _createSpec(
              ["parcels", index, "insetDimensions"],
              `${width} × ${height}`,
              [640, y + 58, 290, 12, 2],
            ),
          ]
        : []),
      ...(width === 0 || height === 0
        ? [
            _createSpec(["parcels", index, "empty"], input.copy.empty, [
              640,
              y + 92,
              290,
              12,
              3,
            ]),
          ]
        : []),
    ];
  });
}

function _matchesCategory(
  context: ParcelDiagContext,
  predicate: (item: ParcelObstacle) => boolean,
): boolean {
  return doesParcelCategoryContribute(
    context.baseRect,
    context.allRect,
    clearParcelObstacleBands(
      context.bands,
      context.baseRect,
      context.obstacles.filter(predicate),
    ),
  );
}

function _matchesMotionStrictly(
  context: ParcelDiagContext,
  kind: ParcelMotionKind,
): boolean {
  const withoutKind = clearParcelObstacleBands(
    context.bands,
    context.baseRect,
    context.obstacles.filter((item) => {
      return !item.motions.some((motion) => {
        return motion === kind;
      });
    }),
  );
  return doesParcelMotionStrictlyTighten(withoutKind, context.allRect);
}

function _getSlotDiagnostic(
  context: ParcelDiagContext,
): ParcelSlotDiagnostic | undefined {
  const { slot, theme } = context;
  const hasBox =
    theme.semantic.sketch.box.roughness > 0 &&
    _matchesCategory(context, (item) => {
      return item.kind === "box";
    });
  const hasShape =
    theme.semantic.sketch.shape.roughness > 0 &&
    _matchesCategory(context, (item) => {
      return item.kind === "shape";
    });
  const motionKinds = MOTION_KINDS.filter((kind) => {
    return _matchesMotionStrictly(context, kind);
  });
  return getParcelSlotDiagnostic({
    theme,
    boxNeighbor: hasBox
      ? createParcelNeighbor(slot.slotId, "sketch.box")
      : undefined,
    shapeNeighbor: hasShape
      ? createParcelNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor:
      motionKinds.length > 0
        ? createParcelNeighbor(slot.slotId, `motion.${motionKinds[0]}.easing`)
        : undefined,
  });
}

function _clearOneSlot(
  slot: WrappedTextSlot,
  theme: ResolvedVideoTheme,
  obstacles: readonly ParcelObstacle[],
): WrappedTextSlot {
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  if (slot.text.trim().length === 0) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(baseRect, baseRect),
    };
  }
  const bands = getStockSlotLineBounds(slot);
  const allRect = clearParcelObstacleBands(bands, baseRect, obstacles);
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ..._getSlotDiagnostic({
      slot,
      theme,
      bands,
      baseRect,
      allRect,
      obstacles,
    }),
  };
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
  const timeline = getParcelTimelineFromTheme(input, theme);
  const metrics = getParcelThemeMetrics(theme);
  const obstacles = getParcelObstacleBoxes({ input, timeline, metrics });
  const specs = [
    ..._getHeaderSpecs(input),
    ..._getFooterSpecs(input),
    ..._getLedgerSpecs(input),
  ];
  const baseSlots = specs.map((spec) => {
    return getStockLabelSlot(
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
  });
  return withStockTextClearance(
    baseSlots,
    getParcelClearanceRelations(input),
  ).map((slot) => {
    return _clearOneSlot(slot as WrappedTextSlot, theme, obstacles);
  });
}
