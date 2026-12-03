import { prop } from "@avandar/utils";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import { SPECIMEN_ALIQUOT_BALANCE_ITEM } from "../SpecimenAliquotBalanceTextGeometry";
import { getSpecimenVolumeEnvelopeTexts } from "./getSpecimenVolumeEnvelopeTexts";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SpecimenAliquotBalance.schema";

type LedgerValueRange = Readonly<{ minimum: number; maximum: number }>;

type LedgerValueSpec = Readonly<{
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  range?: LedgerValueRange;
}>;

type LedgerAndSummaryOptions = Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
  totalTransferred: number;
  settledRemainder: number;
}>;

const LEDGER_KEYS = [
  "source",
  "tubes",
  "parentVolume",
  "transferred",
  "remainder",
] as const;

function _getLedgerValueSpecs(
  input: Readonly<Input>,
  totalTransferred: number,
  settledRemainder: number,
): LedgerValueSpec[] {
  return [
    { fieldPath: ["parent"], text: "1" },
    { fieldPath: ["aliquots"], text: String(input.aliquots.length + 1) },
    { fieldPath: ["parent", "volume"], text: String(input.parent.volume) },
    {
      fieldPath: ["aliquots"],
      text: totalTransferred.toFixed(1),
      range: { minimum: 0, maximum: totalTransferred },
    },
    {
      fieldPath: ["parent", "volume"],
      text: settledRemainder.toFixed(1),
      range: { minimum: settledRemainder, maximum: input.parent.volume },
    },
  ];
}

function _createLedgerValueSlot(
  theme: ResolvedVideoTheme,
  key: (typeof LEDGER_KEYS)[number],
  spec: LedgerValueSpec,
  y: number,
): WrappedTextSlot {
  const valueBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SPECIMEN_ALIQUOT_BALANCE_ITEM,
      spec.fieldPath,
      spec.text,
      740,
      y,
      65,
      18,
      1,
    ),
    slotId: `ledger.${key}`,
    anchor: "end",
    breakLongWords: false,
  };
  return spec.range
    ? {
        ...valueBase,
        envelopeTexts: getSpecimenVolumeEnvelopeTexts({
          slot: valueBase,
          ...spec.range,
        }),
      }
    : valueBase;
}

/**
 * Declares ledger label/value rows and the conditional conserved equation slot
 * for `specimen-aliquot-balance`.
 */
export function getSpecimenLedgerAndEquationSlots(
  options: Readonly<LedgerAndSummaryOptions>,
): WrappedTextSlot[] {
  const { input, theme, totalTransferred, settledRemainder } = options;
  const specs = _getLedgerValueSpecs(input, totalTransferred, settledRemainder);
  const ledgerSlots = LEDGER_KEYS.flatMap((key, index) => {
    const y = 112 + index * 88;
    const labelSlot = getStockLabelSlot(
      theme,
      SPECIMEN_ALIQUOT_BALANCE_ITEM,
      ["copy", key],
      input.copy[key],
      755,
      y,
      175,
      12,
      5,
    );
    return [labelSlot, _createLedgerValueSlot(theme, key, specs[index], y)];
  });
  if (!input.showEquation) {
    return ledgerSlots;
  }
  const volumes = input.aliquots.map(prop("volume")).join(" + ");
  return [
    ...ledgerSlots,
    {
      ...getStockLabelSlot(
        theme,
        SPECIMEN_ALIQUOT_BALANCE_ITEM,
        ["parent", "volume"],
        `${input.parent.volume} = ${volumes} + ${settledRemainder}`,
        50,
        545,
        620,
        20,
        2,
      ),
      slotId: "equation",
    },
  ];
}
