import { propEq } from "@avandar/utils";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  CHIP_CORNER,
  CHIP_HEIGHT,
  CHIP_OFFSET_X,
  CHIP_OFFSET_Y,
  CHIP_WIDTH,
  createSpineNeighbor,
  ENTITY_SPINE_ITEM,
  getEntityAggregateSum,
  getSortedSpineObservations,
  getSpineGroupStartY,
  getSpineSlotDiagnostic,
  SPINE_CORNER,
  SPINE_HEIGHT,
  SPINE_RESULT_X,
  SPINE_SETTLED_X,
  SPINE_WIDTH,
  SPINE_Y_BASE,
  SPINE_Y_STEP,
  STACK_X,
  type IndexedSpineObservation,
} from "../EntitySpineTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../EntitySpineAssembly.schema";

type ForegroundSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _buildGroupEntityIdSlot(
  input: Readonly<Input>,
  entity: Input["entities"][number],
  entityIndex: number,
  hasPriorGroup: boolean,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot {
  const groupStart = getSpineGroupStartY(input, entityIndex);
  const top = hasPriorGroup ? groupStart - 13.5 : STOCK_TEXT_CANVAS.y;
  const bottom = groupStart + 36 - CHIP_OFFSET_Y - BOX_HALF_STROKE;
  const right = SPINE_SETTLED_X - BOX_HALF_STROKE;
  const base = getLiteralDataTextSlot({
    theme,
    item: ENTITY_SPINE_ITEM,
    slotId: `groups.${entityIndex}.entityId`,
    fieldPath: ["entities", entityIndex, "id"],
    text: entity.id,
    x: STACK_X,
    y: groupStart + 14,
    width: right - STACK_X,
  });
  return {
    ...base,
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: top,
      width: Math.max(0.01, right - STOCK_TEXT_CANVAS.x),
      height: Math.max(0.01, bottom - top),
    },
    ...getSpineSlotDiagnostic({
      theme,
      boxNeighbor: createSpineNeighbor(
        `groups.${entityIndex}.stack`,
        "sketch.box",
      ),
      includeTravel: true,
    }),
  };
}

function _getChipBounds(
  slot: WrappedTextSlot,
  stackY: number,
  theme: ResolvedVideoTheme,
): StockTextRectangle {
  const chipLeft = STACK_X - CHIP_OFFSET_X;
  const chipTop = stackY - CHIP_OFFSET_Y;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: CHIP_WIDTH,
    height: CHIP_HEIGHT,
    radius: CHIP_CORNER * theme.semantic.corner.scale,
    stroke: BOX_HALF_STROKE,
    top: chipTop,
  });
  const left = chipLeft + BOX_HALF_STROKE + inset;
  const right = chipLeft + CHIP_WIDTH - BOX_HALF_STROKE - inset;
  return {
    x: left,
    y: chipTop + BOX_HALF_STROKE,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, CHIP_HEIGHT - 2 * BOX_HALF_STROKE),
  };
}

function _buildContributionSlot(
  input: Readonly<Input>,
  entry: Readonly<IndexedSpineObservation>,
  rank: number,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const { observation, originalIndex, entityIndex } = entry;
  const stackY = getSpineGroupStartY(input, entityIndex) + 36 + rank * 20;
  const base = getStockLabelSlot(
    theme,
    ENTITY_SPINE_ITEM,
    ["observations", originalIndex, "value"],
    String(observation.value),
    STACK_X,
    stackY,
    216,
    12,
    1,
  );
  return {
    ...base,
    slotId: `contributions.${originalIndex}.value`,
    availableBounds: _getChipBounds(base, stackY, theme),
    ...getSpineSlotDiagnostic({
      theme,
      boxNeighbor: createSpineNeighbor(
        `contributions.${originalIndex}.chip`,
        "sketch.box",
      ),
      includeTravel: true,
    }),
  };
}

function _getSumBounds(
  slot: WrappedTextSlot,
  input: Readonly<Input>,
  entityIndex: number,
  theme: ResolvedVideoTheme,
): StockTextRectangle {
  const rowY = SPINE_Y_BASE + entityIndex * SPINE_Y_STEP;
  const fieldY = 138 + entityIndex * SPINE_Y_STEP;
  const gapY = 216 + entityIndex * SPINE_Y_STEP;
  const radius = SPINE_CORNER * theme.semantic.corner.scale;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: SPINE_WIDTH,
    height: SPINE_HEIGHT,
    radius,
    stroke: BOX_HALF_STROKE,
    top: rowY,
  });
  const left = SPINE_SETTLED_X + BOX_HALF_STROKE + inset;
  const right = SPINE_SETTLED_X + SPINE_WIDTH - BOX_HALF_STROKE - inset;
  const gapTopOffset = gapY - (rowY + SPINE_HEIGHT + BOX_HALF_STROKE);
  const hasNextRow = entityIndex + 1 < input.entities.length;
  const gapBottomOffset = hasNextRow
    ? SPINE_Y_BASE + (entityIndex + 1) * SPINE_Y_STEP - BOX_HALF_STROKE - gapY
    : STOCK_TEXT_CANVAS.height - gapY;
  const top = Math.max(rowY + BOX_HALF_STROKE, fieldY - gapTopOffset);
  const bottom = Math.min(
    rowY + SPINE_HEIGHT - BOX_HALF_STROKE,
    fieldY + gapBottomOffset,
  );
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _buildSumSlot(
  input: Readonly<Input>,
  entityIndex: number,
  sum: number,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  const fieldY = 138 + entityIndex * SPINE_Y_STEP;
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      ENTITY_SPINE_ITEM,
      ["entities", entityIndex],
      String(sum),
      SPINE_RESULT_X,
      fieldY,
      216,
      12,
      1,
    ),
    slotId: `sums.${entityIndex}.value`,
  };
  return {
    ...base,
    availableBounds: _getSumBounds(base, input, entityIndex, theme),
    ...getSpineSlotDiagnostic({
      theme,
      boxNeighbor: createSpineNeighbor(
        `entities.${entityIndex}.row`,
        "sketch.box",
      ),
      includeTravel: true,
    }),
  };
}

/**
 * Declares foreground `groups.<index>.entityId`,
 * `contributions.<index>.value`, and `sums.<index>.value` slots for
 * `getEntitySpineTextSlots`.
 */
export function getEntitySpineForegroundSlots({
  input,
  theme,
}: Readonly<ForegroundSlotsOptions>): TextSlot[] {
  const activeEntities = input.entities
    .map((entity, entityIndex) => {
      return {
        entity,
        entityIndex,
        sum: getEntityAggregateSum(input, entity.id),
      };
    })
    .filter(
      (
        entry,
      ): entry is {
        entity: Input["entities"][number];
        entityIndex: number;
        sum: number;
      } => {
        return entry.sum !== undefined;
      },
    );
  const groupSlots = activeEntities.map((entry, activeIndex) => {
    return _buildGroupEntityIdSlot(
      input,
      entry.entity,
      entry.entityIndex,
      activeIndex > 0,
      theme,
    );
  });
  const sorted = getSortedSpineObservations(input);
  const contributionSlots = sorted.map((entry) => {
    const entityRows = input.observations.filter(
      propEq("entityId", entry.observation.entityId),
    );
    const rank = entityRows.findIndex(propEq("id", entry.observation.id));
    return _buildContributionSlot(input, entry, rank, theme);
  });
  const sumSlots = activeEntities.map((entry) => {
    return _buildSumSlot(input, entry.entityIndex, entry.sum, theme);
  });
  return [...groupSlots, ...contributionSlots, ...sumSlots];
}
