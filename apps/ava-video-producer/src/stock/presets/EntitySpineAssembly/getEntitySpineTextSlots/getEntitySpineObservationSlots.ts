import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  createSpineNeighbor,
  ENTITY_SPINE_ITEM,
  getSortedSpineObservations,
  getSpineSlotDiagnostic,
  OBS_CARD_HEIGHT,
  OBS_CARD_WIDTH,
  OBS_CARD_X,
  OBS_Y_BASE,
  OBS_Y_STEP,
  type IndexedSpineObservation,
} from "../EntitySpineTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../EntitySpineAssembly.schema";

type ObservationSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _getObservationCardBounds(
  slot: TextSlot,
  cardY: number,
  theme: ResolvedVideoTheme,
): StockTextRectangle {
  const radius = theme.semantic.corner.chip * theme.semantic.corner.scale;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: OBS_CARD_WIDTH,
    height: OBS_CARD_HEIGHT,
    radius,
    stroke: BOX_HALF_STROKE,
    top: cardY,
  });
  const left = OBS_CARD_X + BOX_HALF_STROKE + inset;
  const right = OBS_CARD_X + OBS_CARD_WIDTH - BOX_HALF_STROKE - inset;
  const top = cardY + BOX_HALF_STROKE;
  const bottom = cardY + OBS_CARD_HEIGHT - BOX_HALF_STROKE;
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _buildObservationBaseSlots(
  entry: Readonly<IndexedSpineObservation>,
  cardY: number,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  const { observation, originalIndex } = entry;
  return [
    getLiteralDataTextSlot({
      theme,
      item: ENTITY_SPINE_ITEM,
      slotId: `observations.${originalIndex}.id`,
      fieldPath: ["observations", originalIndex, "id"],
      text: observation.id,
      x: OBS_CARD_X + 10,
      y: cardY + 14,
      width: OBS_CARD_WIDTH - 10,
    }),
    getLiteralDataTextSlot({
      theme,
      item: ENTITY_SPINE_ITEM,
      slotId: `observations.${originalIndex}.entityId`,
      fieldPath: ["observations", originalIndex, "entityId"],
      text: observation.entityId,
      x: OBS_CARD_X + 10,
      y: cardY + 32,
      width: OBS_CARD_WIDTH - 10,
    }),
    getStockLabelSlot(
      theme,
      ENTITY_SPINE_ITEM,
      ["observations", originalIndex, "value"],
      String(observation.value),
      OBS_CARD_X + 10,
      cardY + 50,
      320,
      12,
      1,
    ),
  ];
}

function _buildOneObservationSlots(
  entry: Readonly<IndexedSpineObservation>,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  const { originalIndex, sortedIndex } = entry;
  const cardY = OBS_Y_BASE + sortedIndex * OBS_Y_STEP;
  const diagnostic = getSpineSlotDiagnostic({
    theme,
    boxNeighbor: createSpineNeighbor(
      `observations.${originalIndex}.card`,
      "sketch.box",
    ),
    shapeNeighbor: createSpineNeighbor(
      `observations.${originalIndex}.connector`,
      "sketch.shape",
    ),
  });
  return _buildObservationBaseSlots(entry, cardY, theme).map((slot) => {
    return {
      ...slot,
      availableBounds: _getObservationCardBounds(slot, cardY, theme),
      ...diagnostic,
    };
  });
}

/**
 * Declares `observations.<index>.{id,entityId,value}` slots when source rows
 * are visible for `getEntitySpineTextSlots`.
 */
export function getEntitySpineObservationSlots({
  input,
  theme,
}: Readonly<ObservationSlotsOptions>): TextSlot[] {
  if (!input.showSourceRows) {
    return [];
  }
  return getSortedSpineObservations(input).flatMap((entry) => {
    return _buildOneObservationSlots(entry, theme);
  });
}
