import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  OUTREACH_ITEM,
  OUTREACH_LEDGER_KEYS,
  getOutreachLedgerEnvelopes,
  type OutreachLedgerEnvelope,
  type OutreachLedgerKey,
} from "../OutreachHouseholdRevisitsTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../OutreachHouseholdRevisits.schema";

function _isLedgerColumnVisible(
  input: Readonly<Input>,
  key: OutreachLedgerKey,
): boolean {
  return key === "visits" || key === "visited" ? input.showUniqueLedger : true;
}

function _createLedgerValueSlot(
  theme: ResolvedVideoTheme,
  key: OutreachLedgerKey,
  x: number,
  envelope: Readonly<OutreachLedgerEnvelope>,
): WrappedTextSlot {
  return {
    item: OUTREACH_ITEM,
    slotId: `ledger.${key}.value`,
    fieldPath: [key === "denominator" ? "households" : "visits"],
    tokenPath: "text.graphic.data",
    text: envelope.finalValue,
    envelopeTexts: envelope.envelopeTexts,
    role: theme.semantic.text.graphic.data,
    x,
    y: 448,
    width: 135,
    fontSize: 20,
    maxLines: 1,
    normalizeWhitespace: true,
    breakLongWords: false,
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

/**
 * Declares animated ledger count slots (with frame-invariant `envelopeTexts`)
 * and ledger caption slots before directional text-to-text clearance.
 */
export function getOutreachLedgerSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const envelopes = getOutreachLedgerEnvelopes(input);
  return OUTREACH_LEDGER_KEYS.flatMap((key, index) => {
    if (!_isLedgerColumnVisible(input, key)) {
      return [];
    }
    const x = 45 + index * 150;
    return [
      _createLedgerValueSlot(theme, key, x, envelopes[key]),
      getStockLabelSlot(
        theme,
        OUTREACH_ITEM,
        ["copy", key],
        input.copy[key],
        x,
        478,
        135,
        12,
        7,
      ),
    ];
  });
}
