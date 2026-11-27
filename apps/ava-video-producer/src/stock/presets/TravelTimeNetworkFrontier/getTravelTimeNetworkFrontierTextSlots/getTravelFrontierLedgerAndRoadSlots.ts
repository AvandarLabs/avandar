import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockRawSlot,
} from "../../../primitives/stockTextSlots";
import { getTravelCostsFromInput } from "../getTravelCostsFromInput";
import {
  TRAVEL_FRONTIER_ITEM,
  getTravelFrontierNativeSecondaryRole,
  type TravelFrontierTextEffectField,
} from "../TravelTimeNetworkFrontierTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../TravelTimeNetworkFrontier.schema";

type CostedNode = ReturnType<typeof getTravelCostsFromInput>[number];

/** Base slot plus paint-role and obstacle-gating metadata for clearance. */
export type TravelFrontierBaseSlotEntry = {
  slot: TextSlot;
  markerIndex?: number;
  roadIndex?: number;
  textEffectField?: TravelFrontierTextEffectField;
};

function _createMarkerEntry(
  theme: ResolvedVideoTheme,
  node: Readonly<Input["nodes"][number]>,
  index: number,
): TravelFrontierBaseSlotEntry {
  const centerX = 48 + node.x * 4;
  const centerY = 150 + node.y * 3.4;
  return {
    slot: getStockRawSlot(theme, {
      item: TRAVEL_FRONTIER_ITEM,
      slotId: `nodes.${index}.marker`,
      fieldPath: ["nodes", index, "id"],
      text: String(index + 1),
      x: centerX,
      y: centerY + 4,
      width: 20,
      anchor: "middle",
      roleName: "data",
    }),
    markerIndex: index,
    textEffectField: "text.graphic.data",
  };
}

function _createLedgerCostSlot(
  theme: ResolvedVideoTheme,
  node: Readonly<CostedNode>,
  index: number,
): SingleLineTextSlot {
  const secondaryRole = getTravelFrontierNativeSecondaryRole(theme);
  return {
    item: TRAVEL_FRONTIER_ITEM,
    slotId: `nodes.${index}.cost`,
    fieldPath: ["nodes", index, "id"],
    tokenPath: "text.graphic.secondary",
    text: String(node.cost),
    role: secondaryRole,
    fontSize: secondaryRole.fontSize,
    x: 890,
    y: 156 + index * 54,
    width: 890,
    anchor: "end",
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

function _createLedgerIndexEntry(
  theme: ResolvedVideoTheme,
  index: number,
  y: number,
): TravelFrontierBaseSlotEntry {
  const valueRole = theme.semantic.text.graphic.value;
  return {
    slot: {
      item: TRAVEL_FRONTIER_ITEM,
      slotId: `nodes.${index}.index`,
      fieldPath: ["nodes", index, "id"],
      tokenPath: "text.graphic.value",
      text: `${index + 1}·`,
      role: valueRole,
      fontSize: valueRole.fontSize,
      x: 540,
      y,
      width: STOCK_TEXT_CANVAS.width - 540,
      anchor: "start",
      policy: "single-line",
      classicValidation: { policy: "unbounded" },
      availableBounds: STOCK_TEXT_CANVAS,
    },
    textEffectField: "text.graphic.value",
  };
}

function _createLedgerRowEntries(
  theme: ResolvedVideoTheme,
  showCosts: boolean,
  node: Readonly<CostedNode>,
  index: number,
): TravelFrontierBaseSlotEntry[] {
  const y = 156 + index * 54;
  const indexEntry = _createLedgerIndexEntry(theme, index, y);
  const labelEntry: TravelFrontierBaseSlotEntry = {
    slot: getStockLabelSlot(
      theme,
      TRAVEL_FRONTIER_ITEM,
      ["nodes", index, "label"],
      node.label,
      575,
      y,
      210,
      14,
      3,
    ),
  };
  return showCosts
    ? [
        indexEntry,
        labelEntry,
        { slot: _createLedgerCostSlot(theme, node, index) },
      ]
    : [indexEntry, labelEntry];
}

function _createRoadCostEntries(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TravelFrontierBaseSlotEntry[] {
  return input.roads.flatMap((road, index) => {
    const column = index % 4;
    const y = 532 + Math.floor(index / 4) * 32;
    const idEntry: TravelFrontierBaseSlotEntry = {
      slot: getStockLabelSlot(
        theme,
        TRAVEL_FRONTIER_ITEM,
        ["roads", index, "id"],
        road.id,
        40 + column * 220,
        y,
        155,
        12,
        2,
      ),
      roadIndex: index,
    };
    const minutesEntry: TravelFrontierBaseSlotEntry = {
      slot: getStockRawSlot(theme, {
        item: TRAVEL_FRONTIER_ITEM,
        slotId: `roads.${index}.minutes`,
        fieldPath: ["roads", index, "minutes"],
        text: String(road.minutes),
        x: 238 + column * 220,
        y,
        width: 238 + column * 220,
        anchor: "end",
        roleName: "data",
      }),
      roadIndex: index,
      textEffectField: "text.graphic.data",
    };
    return [idEntry, minutesEntry];
  });
}

function _createHeaderEntries(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TravelFrontierBaseSlotEntry[] {
  return [
    {
      slot: getStockLabelSlot(
        theme,
        TRAVEL_FRONTIER_ITEM,
        ["modeLabel"],
        input.modeLabel,
        40,
        38,
        880,
        20,
        2,
      ),
    },
    {
      slot: getStockLabelSlot(
        theme,
        TRAVEL_FRONTIER_ITEM,
        ["budgetMinutes"],
        `≤ ${input.budgetMinutes} minutes`,
        540,
        100,
        380,
        20,
        2,
      ),
    },
  ];
}

/**
 * Declares base header, map marker, ledger row, and optional road cost
 * entries for `travel-time-network-frontier` before clearance tightening.
 */
export function getTravelFrontierLedgerAndRoadSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TravelFrontierBaseSlotEntry[] {
  const headerEntries = _createHeaderEntries(input, theme);
  const nodeEntries = getTravelCostsFromInput(input).flatMap((node, index) => {
    return [
      _createMarkerEntry(theme, node, index),
      ..._createLedgerRowEntries(theme, input.showCosts, node, index),
    ];
  });
  return input.showCosts
    ? [
        ...headerEntries,
        ...nodeEntries,
        ..._createRoadCostEntries(input, theme),
      ]
    : [...headerEntries, ...nodeEntries];
}
