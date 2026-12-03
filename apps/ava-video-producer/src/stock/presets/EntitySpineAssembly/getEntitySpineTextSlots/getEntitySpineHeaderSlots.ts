import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  CHIP_HEIGHT,
  CHIP_OFFSET_X,
  CHIP_OFFSET_Y,
  CHIP_WIDTH,
  createSpineNeighbor,
  ENTITY_SPINE_ITEM,
  getSpineGroupStartY,
  getSpineSlotDiagnostic,
  OBS_CARD_HEIGHT,
  OBS_CARD_WIDTH,
  OBS_CARD_X,
  OBS_Y_BASE,
  OBS_Y_STEP,
  SPINE_HEIGHT,
  SPINE_SETTLED_X,
  SPINE_Y_BASE,
  SPINE_Y_STEP,
  STACK_X,
  STACK_Y_BASE,
  START_CHIP_X,
  START_CHIP_Y_BASE,
} from "../EntitySpineTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../EntitySpineAssembly.schema";

type HeaderSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _getLowestStackChipBottom(input: Readonly<Input>): number {
  return input.entities.reduce<number>((lowest, entity, entityIndex) => {
    const count = input.observations.filter((row) => {
      return row.entityId === entity.id;
    }).length;
    if (count === 0) {
      return lowest;
    }
    const groupStart = getSpineGroupStartY(input, entityIndex);
    const lastStackY = groupStart + 36 + (count - 1) * 20;
    const chipBottom =
      lastStackY - CHIP_OFFSET_Y + CHIP_HEIGHT + BOX_HALF_STROKE;
    return Math.max(lowest, chipBottom);
  }, STOCK_TEXT_CANVAS.y);
}

function _overlapsRangeX(
  lines: ReturnType<typeof getStockSlotLineBounds>,
  xMin: number,
  xMax: number,
): boolean {
  return lines.some((line) => {
    return line.xMax > xMin && line.xMin < xMax;
  });
}

function _getColumnOverlapFlags(
  input: Readonly<Input>,
  base: WrappedTextSlot,
): {
  hitsObs: boolean;
  hitsStartChip: boolean;
  hitsStack: boolean;
  hitsSpine: boolean;
} {
  const lines = getStockSlotLineBounds(base);
  return {
    hitsObs:
      input.showSourceRows &&
      _overlapsRangeX(
        lines,
        OBS_CARD_X - BOX_HALF_STROKE,
        OBS_CARD_X + OBS_CARD_WIDTH + BOX_HALF_STROKE,
      ),
    hitsStartChip:
      input.observations.length > 0 &&
      _overlapsRangeX(
        lines,
        START_CHIP_X - CHIP_OFFSET_X - BOX_HALF_STROKE,
        START_CHIP_X - CHIP_OFFSET_X + CHIP_WIDTH + BOX_HALF_STROKE,
      ),
    hitsStack: _overlapsRangeX(
      lines,
      STACK_X - CHIP_OFFSET_X - BOX_HALF_STROKE,
      STACK_X - CHIP_OFFSET_X + CHIP_WIDTH + BOX_HALF_STROKE,
    ),
    hitsSpine: _overlapsRangeX(
      lines,
      SPINE_SETTLED_X - BOX_HALF_STROKE,
      STOCK_TEXT_CANVAS.width,
    ),
  };
}

function _getContextTopAndNeighbor(
  input: Readonly<Input>,
  base: WrappedTextSlot,
): {
  top: number;
  boxNeighbor: ReturnType<typeof createSpineNeighbor> | undefined;
  includeTravel: boolean;
} {
  const { hitsObs, hitsStartChip, hitsStack, hitsSpine } =
    _getColumnOverlapFlags(input, base);
  const obsBottom = hitsObs
    ? OBS_Y_BASE +
      (input.observations.length - 1) * OBS_Y_STEP +
      OBS_CARD_HEIGHT +
      BOX_HALF_STROKE
    : STOCK_TEXT_CANVAS.y;
  const startChipBottom = hitsStartChip
    ? START_CHIP_Y_BASE -
      CHIP_OFFSET_Y +
      (input.observations.length - 1) * OBS_Y_STEP +
      CHIP_HEIGHT +
      BOX_HALF_STROKE
    : STOCK_TEXT_CANVAS.y;
  const stackBottom = hitsStack
    ? _getLowestStackChipBottom(input)
    : STOCK_TEXT_CANVAS.y;
  const spineBottom = hitsSpine
    ? SPINE_Y_BASE +
      (input.entities.length - 1) * SPINE_Y_STEP +
      SPINE_HEIGHT +
      BOX_HALF_STROKE
    : STOCK_TEXT_CANVAS.y;
  const boxNeighbor = hitsObs
    ? createSpineNeighbor("observations.last.card", "sketch.box")
    : hitsStartChip || hitsStack
      ? createSpineNeighbor("contributions.last.chip", "sketch.box")
      : hitsSpine
        ? createSpineNeighbor("entities.last.row", "sketch.box")
        : undefined;
  return {
    top: Math.max(obsBottom, startChipBottom, stackBottom, spineBottom),
    boxNeighbor,
    includeTravel: hitsStartChip || hitsStack || hitsSpine,
  };
}

function _buildContextSlot({
  input,
  theme,
}: Readonly<HeaderSlotsOptions>): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    ENTITY_SPINE_ITEM,
    ["copy", "context"],
    input.copy.context,
    50,
    580,
    850,
    14,
    1,
  );
  const { top, boxNeighbor, includeTravel } = _getContextTopAndNeighbor(
    input,
    base,
  );
  return {
    ...base,
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: top,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, STOCK_TEXT_CANVAS.height - top),
    },
    ...getSpineSlotDiagnostic({ theme, boxNeighbor, includeTravel }),
  };
}

function _getPhaseBottomAndNeighbor(
  input: Readonly<Input>,
  base: WrappedTextSlot,
): {
  bottom: number;
  boxNeighbor: ReturnType<typeof createSpineNeighbor> | undefined;
  includeTravel: boolean;
} {
  const { hitsObs, hitsStartChip, hitsStack, hitsSpine } =
    _getColumnOverlapFlags(input, base);
  const bottom = Math.min(
    hitsObs ? OBS_Y_BASE - BOX_HALF_STROKE : STOCK_TEXT_CANVAS.height,
    hitsStartChip
      ? START_CHIP_Y_BASE - CHIP_OFFSET_Y - BOX_HALF_STROKE
      : STOCK_TEXT_CANVAS.height,
    hitsStack
      ? STACK_Y_BASE + 36 - CHIP_OFFSET_Y - BOX_HALF_STROKE
      : STOCK_TEXT_CANVAS.height,
    hitsSpine ? SPINE_Y_BASE - BOX_HALF_STROKE : STOCK_TEXT_CANVAS.height,
  );
  const boxNeighbor = hitsObs
    ? createSpineNeighbor("observations.0.card", "sketch.box")
    : hitsStartChip || hitsStack
      ? createSpineNeighbor("contributions.0.chip", "sketch.box")
      : hitsSpine
        ? createSpineNeighbor("entities.0.row", "sketch.box")
        : undefined;
  return {
    bottom,
    boxNeighbor,
    includeTravel: hitsStartChip || hitsStack || hitsSpine,
  };
}

function _buildPhaseCaptionSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  field: "before" | "after",
): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    ENTITY_SPINE_ITEM,
    ["copy", field],
    input.copy[field],
    50,
    30,
    850,
    14,
    1,
  );
  const { bottom, boxNeighbor, includeTravel } = _getPhaseBottomAndNeighbor(
    input,
    base,
  );
  return {
    ...base,
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: STOCK_TEXT_CANVAS.y,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, bottom - STOCK_TEXT_CANVAS.y),
    },
    ...getSpineSlotDiagnostic({ theme, boxNeighbor, includeTravel }),
  };
}

function _buildFieldHeaderSlot(
  theme: ResolvedVideoTheme,
  field: "label" | "unit",
  text: string,
  y: number,
  fontSize: 16 | 12,
  maxLines: number,
): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    ENTITY_SPINE_ITEM,
    ["field", field],
    text,
    460,
    y,
    440,
    fontSize,
    maxLines,
  );
  const bottom = SPINE_Y_BASE - BOX_HALF_STROKE;
  return {
    ...base,
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: STOCK_TEXT_CANVAS.y,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, bottom - STOCK_TEXT_CANVAS.y),
    },
    ...getSpineSlotDiagnostic({
      theme,
      boxNeighbor: createSpineNeighbor("entities.0.row", "sketch.box"),
      includeTravel: true,
    }),
  };
}

/**
 * Declares `copy.context`, `copy.before`, `copy.after`, `field.label`, and
 * `field.unit` for `getEntitySpineTextSlots`.
 */
export function getEntitySpineHeaderSlots({
  input,
  theme,
}: Readonly<HeaderSlotsOptions>): WrappedTextSlot[] {
  return [
    _buildContextSlot({ input, theme }),
    _buildPhaseCaptionSlot(input, theme, "before"),
    _buildPhaseCaptionSlot(input, theme, "after"),
    _buildFieldHeaderSlot(theme, "label", input.field.label, 62, 16, 2),
    _buildFieldHeaderSlot(theme, "unit", input.field.unit, 102, 12, 1),
  ];
}
