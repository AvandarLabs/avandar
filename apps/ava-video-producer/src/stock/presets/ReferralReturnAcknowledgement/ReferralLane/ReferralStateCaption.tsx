import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getTypeStyleWithRoom } from "../../../primitives/LabelInRoom/getTypeStyleWithRoom";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReferralState } from "../getReferralLaneStateFromFrame";
import type { Input } from "../ReferralReturnAcknowledgement.schema";
import type { ReactNode } from "react";

type Props = {
  referral: Input["referrals"][number];
  index: number;
  copy: Input["copy"];
  state: ReferralState;
  y: number;
  accent: string;
};

/** The states a referral's own facts lead it through. */
function _getReachableStates({
  attended,
  acknowledged,
}: Readonly<Input["referrals"][number]>): ReferralState[] {
  return [
    "waiting",
    ...(attended ? (["attendedOpen"] as const) : []),
    ...(acknowledged ? (["closed"] as const) : []),
  ];
}

/**
 * Names a referral's state under its row, in a graphic without a ledger. It
 * also measures the captions of its other states, so a short-lived one that
 * does not fit is refused before anything is drawn.
 */
export function ReferralStateCaption({
  referral,
  index,
  copy,
  state,
  y,
  accent,
}: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const getSlot = (shown: ReferralState): WrappedTextSlot => {
    const slot = getWrappedSlotFromHint({
      text: copy[shown],
      hint: {
        slotId: `referrals.${index}.stateCaption.${shown}`,
        fieldPath: ["copy", shown],
      },
      x: 118,
      y,
      width: 470,
      fontSize: 12,
      maxLines: 2,
      breakLongWords: true,
      normalizeWhitespace: true,
      item: collector?.item ?? "stock-graphic",
      tokenPath: "text.graphic.data",
      role: tokens.text.graphic.data,
    });
    return { ...slot, role: getTypeStyleWithRoom({ slot, bottom: y + 19 }) };
  };
  const fitted = measureSlotForPaint({ collector, slot: getSlot(state) });
  if (collector) {
    _getReachableStates(referral).forEach((other) => {
      if (other !== state) {
        measureSlotForPaint({ collector, slot: getSlot(other) });
      }
    });
  }
  return (
    <PaintedFitText
      fitted={fitted}
      color={state === "closed" ? accent : tokens.color.textMuted}
    />
  );
}
