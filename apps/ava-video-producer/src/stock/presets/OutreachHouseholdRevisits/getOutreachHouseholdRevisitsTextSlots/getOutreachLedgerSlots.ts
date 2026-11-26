import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  OUTREACH_ITEM,
  OUTREACH_LEDGER_KEYS,
  createOutreachNeighbor,
  getOutreachLedgerEnvelopes,
  getOutreachSlotDiagnostic,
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

function _buildLedgerValueSlot(
  theme: ResolvedVideoTheme,
  key: OutreachLedgerKey,
  x: number,
  envelope: Readonly<OutreachLedgerEnvelope>,
  mapObstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const base: WrappedTextSlot = {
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
  };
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
      obstacles: mapObstacles,
    }),
    ...getOutreachSlotDiagnostic({
      theme,
      motionNeighbor: createOutreachNeighbor(
        "worker.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

/**
 * Declares animated ledger count slots (with frame-invariant `envelopeTexts`)
 * and ledger caption slots for `getOutreachHouseholdRevisitsTextSlots`.
 */
export function getOutreachLedgerSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  mapObstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const envelopes = getOutreachLedgerEnvelopes(input);
  return OUTREACH_LEDGER_KEYS.flatMap((key, index) => {
    if (!_isLedgerColumnVisible(input, key)) {
      return [];
    }
    const x = 45 + index * 150;
    return [
      _buildLedgerValueSlot(theme, key, x, envelopes[key], mapObstacles),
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
