import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockRawSlot,
} from "../../../primitives/stockTextSlots";
import {
  COLD_CHAIN_CUSTODY_ITEM,
  COLD_CHAIN_LEGEND_KEYS,
  type ColdChainFramePose,
  type ColdChainLegendKey,
} from "../ColdChainCustodyTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ColdChainCustody.schema";
import type { ColdChainObstacle } from "./getColdChainObstaclesForPose";

/** Shared pose-obstacle context for Cold Chain Custody slot builders. */
export type ColdChainSlotBuildContext = Readonly<{
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  poseObstacles: ReadonlyArray<
    Readonly<{
      pose: ColdChainFramePose;
      obstacles: readonly ColdChainObstacle[];
    }>
  >;
}>;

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

function _createLegendRowSlots(
  context: ColdChainSlotBuildContext,
  column: number,
  row: number,
  key: ColdChainLegendKey,
): TextSlot[] {
  const { input, theme } = context;
  const x = 32 + column * 305;
  const y = 415 + row * 48;
  const captionSlot = getStockLabelSlot(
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
  if (!input.showLedger) {
    return [captionSlot];
  }
  return [
    captionSlot,
    getStockRawSlot(theme, {
      item: COLD_CHAIN_CUSTODY_ITEM,
      slotId: `totals.${key}`,
      fieldPath: ["totals", key],
      text: String(_getFactTotal(input, column, row)),
      x,
      y: y + 20,
      width: 16,
      anchor: "start",
      nativeAttributes: true,
    }),
  ];
}

function _createTotalValueSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot {
  const valueRole = theme.semantic.text.graphic.value;
  return {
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
}

function _createFooterLedgerSlots(
  context: ColdChainSlotBuildContext,
): TextSlot[] {
  const { input, theme } = context;
  const arrivalSlot = getStockLabelSlot(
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
  if (!input.showLedger) {
    return [arrivalSlot];
  }
  const totalLabelSlot = getStockLabelSlot(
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
  return [totalLabelSlot, _createTotalValueSlot(input, theme), arrivalSlot];
}

/** Declares all legend caption, subtotal, total, and arrival base slots. */
export function getColdChainLegendSlots(
  context: ColdChainSlotBuildContext,
): TextSlot[] {
  const legendSlots = [0, 1, 2].flatMap((column) => {
    if (column === 0 && !context.input.showMonitoring) {
      return [];
    }
    return COLD_CHAIN_LEGEND_KEYS[column].flatMap((key, row) => {
      return _createLegendRowSlots(context, column, row, key);
    });
  });
  return [...legendSlots, ..._createFooterLedgerSlots(context)];
}
