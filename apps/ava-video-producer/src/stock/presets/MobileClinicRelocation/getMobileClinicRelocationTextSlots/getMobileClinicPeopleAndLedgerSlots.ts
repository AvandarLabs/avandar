import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import { MOBILE_CLINIC_ITEM } from "../MobileClinicRelocationTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../MobileClinicRelocation.schema";

type LedgerRowSpec = {
  key: "people" | "booked" | "unbooked" | "slots" | "open";
  label: string;
  value: string;
  index: number;
};

function _getVisibleLedgerRows(input: Readonly<Input>): LedgerRowSpec[] {
  const numBooked = input.people.filter((person) => {
    return person.slotId !== null;
  }).length;
  const rows: LedgerRowSpec[] = [
    {
      key: "people",
      label: input.copy.people,
      value: String(input.people.length),
      index: 0,
    },
    {
      key: "booked",
      label: input.copy.booked,
      value: String(numBooked),
      index: 1,
    },
    {
      key: "unbooked",
      label: input.copy.unbooked,
      value: String(input.people.length - numBooked),
      index: 2,
    },
  ];
  if (!input.showSlotLedger) {
    return rows;
  }
  return [
    ...rows,
    {
      key: "slots",
      label: input.copy.slots,
      value: `${numBooked} / ${input.slots.length}`,
      index: 3,
    },
    {
      key: "open",
      label: input.copy.open,
      value: String(input.slots.length - numBooked),
      index: 4,
    },
  ];
}

function _buildPeopleSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  peopleGlyphs: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  return input.people.map((person, index) => {
    const base = getStockLabelSlot(
      theme,
      MOBILE_CLINIC_ITEM,
      ["people", index, "label"],
      person.label,
      42 + index * 114,
      445,
      110,
      12,
      3,
    );
    return {
      ...base,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(base),
        initial: {
          left: STOCK_TEXT_CANVAS.x,
          top: STOCK_TEXT_CANVAS.y,
          right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
          bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
        },
        obstacles: peopleGlyphs,
      }),
    };
  });
}

function _buildLedgerSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return _getVisibleLedgerRows(input).flatMap((row) => {
    const x = 50 + row.index * 180;
    const valueSlot: WrappedTextSlot = {
      item: MOBILE_CLINIC_ITEM,
      slotId: `ledger.${row.key}.value`,
      fieldPath: [
        row.key === "slots" || row.key === "open" ? "slots" : "people",
      ],
      tokenPath: "text.graphic.data",
      text: row.value,
      role: theme.semantic.text.graphic.data,
      x,
      y: 495,
      width: 165,
      fontSize: 18,
      maxLines: 1,
      normalizeWhitespace: true,
      breakLongWords: false,
      availableBounds: STOCK_TEXT_CANVAS,
    };
    const labelSlot = getStockLabelSlot(
      theme,
      MOBILE_CLINIC_ITEM,
      ["copy", row.key],
      row.label,
      x,
      516,
      165,
      12,
      6,
    );
    return [valueSlot, labelSlot];
  });
}

/**
 * Declares person row labels and conditional ledger count/label columns for
 * `getMobileClinicRelocationTextSlots`.
 */
export function getMobileClinicPeopleAndLedgerSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  peopleGlyphs: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  return [
    ..._buildPeopleSlots(input, theme, peopleGlyphs),
    ..._buildLedgerSlots(input, theme),
  ];
}
