import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import {
  BLOCKS_ITEM,
  BLOCKS_UNIT_HALF_STROKE,
  createBlocksBounds,
  createBlocksNeighbor,
  getBlocksNativeSmallCaptionRole,
  getBlocksSlotDiagnostic,
} from "../RepeatingBlocksTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../RepeatingBlocksToTable.schema";

type PoseSlotOptions = {
  block: Input["blocks"][number];
  index: number;
  poseKind: "source" | "result";
  x: number;
  y: number;
  rightEdge: number;
  topBound: number;
  showBlockNumbers: boolean;
  theme: ResolvedVideoTheme;
};

function _getPoseDiagnostic(
  options: Readonly<PoseSlotOptions>,
): ReturnType<typeof getBlocksSlotDiagnostic> {
  return getBlocksSlotDiagnostic({
    theme: options.theme,
    shapeNeighbor: createBlocksNeighbor(
      `blocks.${options.index}.${options.poseKind}Rule`,
      "sketch.shape",
    ),
    motionKinds:
      options.poseKind === "result" ? ["travel", "reveal"] : ["reveal"],
    motionNeighbor: createBlocksNeighbor(
      `blocks.${options.index}.${options.poseKind}Travel`,
      options.poseKind === "result"
        ? "motion.travel.easing"
        : "motion.reveal.easing",
    ),
  });
}

function _createPoseNumberSlot(
  options: Readonly<PoseSlotOptions>,
  sharedBounds: StockTextRectangle,
  diagnostic: ReturnType<typeof getBlocksSlotDiagnostic>,
): SingleLineTextSlot {
  const numberField =
    options.poseKind === "source" ? "sourceNumber" : "resultNumber";
  const smallCaption = getBlocksNativeSmallCaptionRole(options.theme);
  return {
    item: BLOCKS_ITEM,
    slotId: `blocks.${options.index}.${numberField}`,
    fieldPath: ["blocks", options.index, numberField],
    tokenPath: "text.graphic.smallCaption",
    text: String(options.index + 1),
    role: smallCaption,
    fontSize: smallCaption.fontSize,
    x: options.x + 4,
    y: options.y,
    width: 26,
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
    availableBounds: sharedBounds,
    ...diagnostic,
  };
}

function _createPoseSlots(options: Readonly<PoseSlotOptions>): TextSlot[] {
  const { block, index, poseKind, x, y, rightEdge, topBound, theme } = options;
  const headingField =
    poseKind === "source" ? "sourceHeading" : "resultHeading";
  const diagnostic = _getPoseDiagnostic(options);
  const ruleBottom = y + 37 - BLOCKS_UNIT_HALF_STROKE;
  const sourceCellTop = 171 - BLOCKS_UNIT_HALF_STROKE;
  const sharedBounds = createBlocksBounds({
    left: x,
    top: topBound,
    right: Math.min(STOCK_TEXT_CANVAS.width, rightEdge),
    bottom: Math.min(
      STOCK_TEXT_CANVAS.height,
      poseKind === "source" ? Math.min(ruleBottom, sourceCellTop) : ruleBottom,
    ),
  });
  const headingSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      BLOCKS_ITEM,
      ["blocks", index, headingField],
      block.heading,
      x + 30,
      y,
      190,
      12,
      3,
    ),
    availableBounds: sharedBounds,
    ...diagnostic,
  };
  if (!options.showBlockNumbers) {
    return [headingSlot];
  }
  const numberSlot = _createPoseNumberSlot(options, sharedBounds, diagnostic);
  const relations: StockTextNeighbors[] = [
    { slotId: numberSlot.slotId, right: [headingSlot.slotId] },
    { slotId: headingSlot.slotId, left: [numberSlot.slotId] },
  ];
  return [...withStockTextClearance([headingSlot, numberSlot], relations)];
}

/**
 * Declares source and result block headings and optional ordinal numbers for
 * `getRepeatingBlocksToTableTextSlots`.
 */
export function getBlocksIdentitySlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  sourceCopyBottom: number,
): TextSlot[] {
  return input.blocks.flatMap((block, index) => {
    const sourceX = 52 + index * 294;
    const sourceSlots = _createPoseSlots({
      block,
      index,
      poseKind: "source",
      x: sourceX,
      y: 135,
      rightEdge:
        index + 1 < input.blocks.length
          ? 52 + (index + 1) * 294
          : STOCK_TEXT_CANVAS.width,
      topBound: sourceCopyBottom,
      showBlockNumbers: input.showBlockNumbers,
      theme,
    });
    const settledY = 280 + index * 112;
    const departureRuleBottom = 172 + BLOCKS_UNIT_HALF_STROKE;
    const departureTopLimit =
      settledY - (210 - Math.max(sourceCopyBottom, departureRuleBottom));
    const priorResultRuleBottom =
      index > 0 ? 280 + (index - 1) * 112 + 37 + BLOCKS_UNIT_HALF_STROKE : 0;
    const resultSlots = _createPoseSlots({
      block,
      index,
      poseKind: "result",
      x: 52,
      y: settledY,
      rightEdge: 300 - BLOCKS_UNIT_HALF_STROKE,
      topBound: Math.max(0, departureTopLimit, priorResultRuleBottom),
      showBlockNumbers: input.showBlockNumbers,
      theme,
    });
    return [...sourceSlots, ...resultSlots];
  });
}
