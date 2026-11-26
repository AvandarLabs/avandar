import { getReferralLedgerLayout } from "../ReferralLedger/getReferralLedgerLayout";
import { createReturnBaseSlot } from "./getReturnSlotHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ReferralReturnAcknowledgement.schema";

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getLedgerValueStates(input: Readonly<Input>): string[][] {
  const frames = LOOP_FRAMES.map((frame) => {
    return getReferralLedgerLayout({ input, frame }).rows;
  });
  return frames[0].map((_row, rowIndex) => {
    return [
      ...new Set(
        frames.map((rows) => {
          return String(rows[rowIndex].value);
        }),
      ),
    ];
  });
}

function _createLedgerPairForColumn(
  row: Readonly<{ state: string; label: string }>,
  index: number,
  values: readonly string[],
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const x = 45 + index * 150;
  return [
    createReturnBaseSlot(
      {
        fieldPath: ["ledger", row.state, "value"],
        text: values[0],
        envelopeTexts: values.length > 1 ? values : undefined,
        x,
        y: 454,
        width: 135,
        fontSize: 18,
        maxLines: 1,
        breakLongWords: false,
      },
      theme,
    ),
    createReturnBaseSlot(
      {
        fieldPath: ["ledger", row.state, "label"],
        text: row.label,
        x,
        y: 478,
        width: 135,
        fontSize: 12,
        maxLines: 7,
        breakLongWords: true,
      },
      theme,
    ),
  ];
}

/** Declares un-cleared ledger counter and label slots when enabled. */
export function getReturnLedgerBaseSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  if (!input.showLedger) {
    return [];
  }
  const valueStates = _getLedgerValueStates(input);
  const rows = getReferralLedgerLayout({ input, frame: 0 }).rows;
  return rows.flatMap((row, index) => {
    return _createLedgerPairForColumn(row, index, valueStates[index], theme);
  });
}
