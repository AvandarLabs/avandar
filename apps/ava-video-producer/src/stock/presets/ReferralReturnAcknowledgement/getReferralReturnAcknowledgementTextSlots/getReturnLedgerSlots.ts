import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { getReferralLedgerLayout } from "../ReferralLedger/getReferralLedgerLayout";
import {
  createReturnNeighbor,
  getReturnSlotDiagnostic,
} from "../ReferralReturnAcknowledgementTextGeometry";
import {
  createReturnBaseSlot,
  getReturnDividerObstacle,
  getReturnSlotLineBands,
  returnRectangleToEdges,
} from "./getReturnSlotHelpers";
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

/** Declares ledger counter and label slots when `showLedger` is enabled. */
export function getReturnLedgerSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  if (!input.showLedger) {
    return [];
  }
  const valueStates = _getLedgerValueStates(input);
  const rows = getReferralLedgerLayout({ input, frame: 0 }).rows;
  const lastLaneY = 162 + (input.referrals.length - 1) * 58;
  const dividerObstacle = getReturnDividerObstacle(lastLaneY, true);
  return rows.flatMap((row, index) => {
    const x = 45 + index * 150;
    const values = valueStates[index];
    const valueBase = createReturnBaseSlot(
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
      getReturnSlotDiagnostic({
        theme,
        shapeNeighbor: createReturnNeighbor(
          "referrals.lastDivider",
          "sketch.shape",
        ),
        motionKinds: ["reveal"],
        motionNeighbor: createReturnNeighbor(
          "root.reveal",
          "motion.reveal.easing",
        ),
      }),
    );
    const valueSlot: WrappedTextSlot = {
      ...valueBase,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getReturnSlotLineBands(valueBase),
        initial: returnRectangleToEdges(STOCK_TEXT_CANVAS),
        obstacles: [dividerObstacle],
      }),
    };
    const labelSlot = createReturnBaseSlot(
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
      getReturnSlotDiagnostic({
        theme,
        motionKinds: ["reveal"],
        motionNeighbor: createReturnNeighbor(
          "root.reveal",
          "motion.reveal.easing",
        ),
      }),
    );
    return [valueSlot, labelSlot];
  });
}
