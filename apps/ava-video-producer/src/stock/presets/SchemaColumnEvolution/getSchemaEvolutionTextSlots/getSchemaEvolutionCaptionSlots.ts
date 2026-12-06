import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  createSchemaEvolutionNeighbor,
  getSchemaEvolutionLaterRowY,
  getSchemaEvolutionSlotDiagnostic,
  HEADER_TOP_OUTER_Y,
  LATER_ROW_ENTRY_OFFSET_Y,
  ROW_HEIGHT,
  SCHEMA_EVOLUTION_ITEM,
} from "../SchemaEvolutionTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SchemaColumnEvolution.schema";

type CaptionSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _buildTopVersionSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const headerDiagnostic = getSchemaEvolutionSlotDiagnostic({
    theme,
    neighbor: createSchemaEvolutionNeighbor("header.frame", "sketch.box"),
    includeBox: true,
  });
  const topBounds = {
    x: 0,
    y: 0,
    width: STOCK_TEXT_CANVAS.width,
    height: HEADER_TOP_OUTER_Y,
  };
  const specs = [
    ["before", input.phaseLabels.before, 80, 375],
    ["expanded", input.phaseLabels.expanded, 500, 380],
  ] as const;
  return specs.map(([key, text, x, width]) => {
    return {
      ...getStockLabelSlot(
        theme,
        SCHEMA_EVOLUTION_ITEM,
        ["phaseLabels", key],
        text,
        x,
        65,
        width,
        16,
        3,
      ),
      availableBounds: topBounds,
      ...headerDiagnostic,
    };
  });
}

function _buildLaterVersionSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  settledLaterBottomY: number,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      SCHEMA_EVOLUTION_ITEM,
      ["phaseLabels", "later"],
      input.phaseLabels.later,
      80,
      520,
      800,
      16,
      1,
    ),
    availableBounds: {
      x: 0,
      y: settledLaterBottomY,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height - settledLaterBottomY,
    },
    ...getSchemaEvolutionSlotDiagnostic({
      theme,
      neighbor: createSchemaEvolutionNeighbor(
        "laterRecord.frame",
        "sketch.box",
      ),
      includeBox: true,
      includeTravel: true,
      includeReveal: true,
      includeLaterTempo: true,
    }),
  };
}

/**
 * Declares optional version captions (`phaseLabels.*`) and the persistent
 * `evidenceLabel` footer for `getSchemaEvolutionTextSlots`.
 */
export function getSchemaEvolutionCaptionSlots({
  input,
  theme,
}: Readonly<CaptionSlotsOptions>): WrappedTextSlot[] {
  const settledLaterBottomY =
    getSchemaEvolutionLaterRowY(input) + ROW_HEIGHT + BOX_HALF_STROKE;
  const enteringLaterBottomY = settledLaterBottomY + LATER_ROW_ENTRY_OFFSET_Y;
  const evidenceSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SCHEMA_EVOLUTION_ITEM,
      ["evidenceLabel"],
      input.evidenceLabel,
      80,
      550,
      800,
      12,
      3,
    ),
    availableBounds: {
      x: 0,
      y: enteringLaterBottomY,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height - enteringLaterBottomY,
    },
    ...getSchemaEvolutionSlotDiagnostic({
      theme,
      neighbor: createSchemaEvolutionNeighbor(
        "laterRecord.frame",
        "sketch.box",
      ),
      includeBox: true,
      includeTravel: true,
    }),
  };
  return input.showVersionLabels
    ? [
        ..._buildTopVersionSlots(input, theme),
        _buildLaterVersionSlot(input, theme, settledLaterBottomY),
        evidenceSlot,
      ]
    : [evidenceSlot];
}
