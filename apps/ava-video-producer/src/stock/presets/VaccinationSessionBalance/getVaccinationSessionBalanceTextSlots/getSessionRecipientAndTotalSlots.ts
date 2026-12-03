import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import { getFontSizeFromStep } from "../../../theme/getFontSizeFromStep";
import {
  VACCINATION_SESSION_ITEM,
  getSessionNativeDataRole,
} from "../VaccinationSessionBalanceTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../VaccinationSessionBalance.schema";

const OUTCOMES = ["administered", "remaining", "discarded"] as const;

/** Base slot plus recipient/totals membership metadata before clearance. */
export type SessionBaseSlotEntry = Readonly<{
  slot: TextSlot;
  recipientIndex?: number;
  isTotal?: boolean;
}>;

function _createTotalValueSlot(
  theme: ResolvedVideoTheme,
  slotId: string,
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  x: number,
): SingleLineTextSlot {
  const role = getSessionNativeDataRole(theme);
  const fontSize = getFontSizeFromStep({
    fontSizes: theme.mantine.fontSizes,
    step: "28",
  });
  return {
    item: VACCINATION_SESSION_ITEM,
    slotId,
    fieldPath,
    tokenPath: "text.graphic.data",
    text,
    role,
    fontSize,
    x,
    y: 570,
    width: STOCK_TEXT_CANVAS.width - x,
    anchor: "start",
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

function _createTotalCaptionSlot(
  theme: ResolvedVideoTheme,
  field: "unit" | "people",
  text: string,
  x: number,
  width: number,
): WrappedTextSlot {
  return getStockLabelSlot(
    theme,
    VACCINATION_SESSION_ITEM,
    ["copy", field],
    text,
    x,
    495,
    width,
    12,
    3,
  );
}

/** Declares base recipient label entries before clearance and obstacle pass. */
export function getSessionRecipientSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SessionBaseSlotEntry[] {
  return input.recipients.map((recipient, index) => {
    return {
      slot: getStockLabelSlot(
        theme,
        VACCINATION_SESSION_ITEM,
        ["recipients", index, "label"],
        recipient.label,
        290 + (index % 2) * 185,
        240 + Math.floor(index / 2) * 90,
        168,
        12,
        3,
      ),
      recipientIndex: index,
    };
  });
}

function _createTotalPair(
  caption: WrappedTextSlot,
  value: SingleLineTextSlot,
): SessionBaseSlotEntry[] {
  return [
    { slot: caption, isTotal: true },
    { slot: value, isTotal: true },
  ];
}

/** Declares optional balancing equation and people-served total entries. */
export function getSessionTotalSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SessionBaseSlotEntry[] {
  if (!input.showEquation && !input.showPeopleTotal) {
    return [];
  }
  const unitCounts = OUTCOMES.map((outcome) => {
    return input.units.filter((unit) => {
      return unit.outcome === outcome;
    }).length;
  });
  const equationEntries = input.showEquation
    ? _createTotalPair(
        _createTotalCaptionSlot(theme, "unit", input.copy.unit, 32, 400),
        _createTotalValueSlot(
          theme,
          "totals.equation",
          ["units"],
          `${input.units.length} = ${unitCounts.join(" + ")}`,
          32,
        ),
      )
    : [];
  const peopleEntries = input.showPeopleTotal
    ? _createTotalPair(
        _createTotalCaptionSlot(theme, "people", input.copy.people, 540, 385),
        _createTotalValueSlot(
          theme,
          "totals.people",
          ["recipients"],
          String(input.recipients.length),
          540,
        ),
      )
    : [];
  return [...equationEntries, ...peopleEntries];
}
