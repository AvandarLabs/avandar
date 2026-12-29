import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint/measureSlotForPaint";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useStateCaptionSlot } from "./useStateCaptionSlot";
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
  const getSlot = useStateCaptionSlot({ copy, index, y });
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
