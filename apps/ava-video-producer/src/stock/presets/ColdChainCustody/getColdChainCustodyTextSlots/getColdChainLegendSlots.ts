import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockRawSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  COLD_CHAIN_CUSTODY_ITEM,
  COLD_CHAIN_LEGEND_KEYS,
  createColdChainNeighbor,
  getColdChainSlotDiagnostic,
  type ColdChainFramePose,
  type ColdChainLegendKey,
} from "../ColdChainCustodyTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ColdChainCustody.schema";

/** Shared pose-obstacle context for Cold Chain Custody slot builders. */
export type ColdChainSlotBuildContext = Readonly<{
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  poseObstacles: ReadonlyArray<
    Readonly<{
      pose: ColdChainFramePose;
      obstacles: readonly StockObstacleBox[];
    }>
  >;
}>;

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
};

function _clearAcrossPoses(
  slot: TextSlot,
  poseObstacles: ColdChainSlotBuildContext["poseObstacles"],
): StockTextRectangle {
  const bands =
    slot.policy === "single-line"
      ? (() => {
          const paint = getStockTextPaint(slot);
          return paint ? [paint] : [];
        })()
      : getStockSlotLineBounds(slot);
  return poseObstacles.reduce<StockTextRectangle>((current, { obstacles }) => {
    return getIntersectedStockBounds(
      current,
      getBoundsClearedOfObstacles({
        bands,
        initial: CANVAS_EDGES,
        obstacles,
      }),
    );
  }, STOCK_TEXT_CANVAS);
}

function _getFactTotal(
  input: Readonly<Input>,
  column: number,
  row: number,
): number {
  const monitoring = ["logged", "review", "missing"] as const;
  const seals = ["intact", "broken", "unknown"] as const;
  return input.crates.filter((crate) => {
    const final = crate.checkpoints[2];
    return column === 0
      ? final.state === monitoring[row]
      : column === 1
        ? final.acknowledged === (row === 0)
        : final.seal === seals[row];
  }).length;
}

function _buildLegendRowSlots(
  context: ColdChainSlotBuildContext,
  column: number,
  row: number,
  key: ColdChainLegendKey,
): TextSlot[] {
  const { input, theme, poseObstacles } = context;
  const x = 32 + column * 305;
  const y = 415 + row * 48;
  const diagnostic = getColdChainSlotDiagnostic({
    theme,
    boxNeighbor:
      column === 1
        ? createColdChainNeighbor(`legend.${key}.mark`, "sketch.box")
        : undefined,
    shapeNeighbor:
      column !== 1
        ? createColdChainNeighbor(`legend.${key}.mark`, "sketch.shape")
        : undefined,
  });
  const captionBase = getStockLabelSlot(
    theme,
    COLD_CHAIN_CUSTODY_ITEM,
    ["copy", key],
    input.copy[key],
    x + 16,
    y,
    280,
    12,
    3,
  );
  const totalSlots: SingleLineTextSlot[] = input.showLedger
    ? [
        (() => {
          const totalBase = getStockRawSlot(theme, {
            item: COLD_CHAIN_CUSTODY_ITEM,
            slotId: `totals.${key}`,
            fieldPath: ["totals", key],
            text: String(_getFactTotal(input, column, row)),
            x,
            y: y + 20,
            width: 16,
            anchor: "start",
            nativeAttributes: true,
          });
          return {
            ...totalBase,
            availableBounds: _clearAcrossPoses(totalBase, poseObstacles),
            ...diagnostic,
          };
        })(),
      ]
    : [];
  return [
    {
      ...captionBase,
      availableBounds: _clearAcrossPoses(captionBase, poseObstacles),
      ...diagnostic,
    },
    ...totalSlots,
  ];
}

function _getFooterLedgerSlots(context: ColdChainSlotBuildContext): TextSlot[] {
  const { input, theme, poseObstacles } = context;
  const arrivalBase = getStockLabelSlot(
    theme,
    COLD_CHAIN_CUSTODY_ITEM,
    ["copy", "arrival"],
    input.copy.arrival,
    335,
    562,
    580,
    12,
    2,
  );
  const arrivalSlot = {
    ...arrivalBase,
    availableBounds: _clearAcrossPoses(arrivalBase, poseObstacles),
  };
  if (!input.showLedger) {
    return [arrivalSlot];
  }
  const totalLabelBase = getStockLabelSlot(
    theme,
    COLD_CHAIN_CUSTODY_ITEM,
    ["copy", "total"],
    input.copy.total,
    32,
    562,
    280,
    12,
    3,
  );
  const valueRole = theme.semantic.text.graphic.value;
  const totalValueBase: SingleLineTextSlot = {
    item: COLD_CHAIN_CUSTODY_ITEM,
    slotId: "totals.total",
    fieldPath: ["crates"],
    tokenPath: "text.graphic.value",
    text: String(input.crates.length),
    role: {
      ...valueRole,
      fontStyle: undefined,
      letterSpacing: undefined,
      textTransform: undefined,
      fontVariantNumeric: undefined,
      strokeWidth: undefined,
      alpha: 1,
    },
    fontSize: valueRole.fontSize,
    policy: "single-line",
    x: 315,
    y: 562,
    width: 20,
    anchor: "start",
    classicValidation: { policy: "unbounded" },
    availableBounds: STOCK_TEXT_CANVAS,
  };
  return [
    {
      ...totalLabelBase,
      availableBounds: _clearAcrossPoses(totalLabelBase, poseObstacles),
    },
    {
      ...totalValueBase,
      availableBounds: _clearAcrossPoses(totalValueBase, poseObstacles),
    },
    arrivalSlot,
  ];
}

/** Declares all legend caption, subtotal, total, and arrival slots. */
export function getColdChainLegendSlots(
  context: ColdChainSlotBuildContext,
): TextSlot[] {
  const legendSlots = [0, 1, 2].flatMap((column) => {
    if (column === 0 && !context.input.showMonitoring) {
      return [];
    }
    return COLD_CHAIN_LEGEND_KEYS[column].flatMap((key, row) => {
      return _buildLegendRowSlots(context, column, row, key);
    });
  });
  return [...legendSlots, ..._getFooterLedgerSlots(context)];
}
