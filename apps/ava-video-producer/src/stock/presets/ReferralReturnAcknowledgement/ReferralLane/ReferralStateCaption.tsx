import { FitText } from "../../../primitives/FitText/FitText";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { getReferralLaneStateFromFrame } from "../getReferralLaneStateFromFrame";
import { referralReturnAcknowledgementContract } from "../ReferralReturnAcknowledgement.contract";
import type { TextFitCollector } from "../../../textFit/textFit.types";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../ReferralReturnAcknowledgement.schema";
import type { ComponentProps, ReactNode } from "react";

type State = ReturnType<typeof getReferralLaneStateFromFrame>["state"];
type Props = Parameters<typeof getReferralLaneStateFromFrame>[0] & {
  accent: string;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  y: number;
  state: State;
};

function _getCaption({
  options,
  state,
}: Readonly<{ options: Readonly<Props>; state: State }>): ComponentProps<
  typeof FitText
> {
  return {
    text: options.input.copy[state],
    fit: {
      slotId: `referrals.${options.index}.stateCaption.${state}`,
      fieldPath: ["copy", state],
    },
    x: 370,
    y: options.y - 12,
    width: 220,
    fontSize: 12,
    maxLines: 4,
    breakLongWords: true,
    normalizeWhitespace: true,
    color: state === "closed" ? options.accent : options.tokens.color.textMuted,
  };
}

function _reportReachableStates({
  collector,
  options,
}: Readonly<{ collector: TextFitCollector; options: Readonly<Props> }>): void {
  // A lane's caption is fixed, so each displayed state needs one witness.
  const states = new Set(
    Array.from(
      { length: referralReturnAcknowledgementContract.loopFrames },
      (_, frame) => {
        return getReferralLaneStateFromFrame({ ...options, frame }).state;
      },
    ),
  );
  states.forEach((state) => {
    const { fit: hint, ...caption } = _getCaption({ options, state });
    collector.report(
      getWrappedSlotFromHint({
        ...caption,
        hint,
        item: collector.item,
        tokenPath: "text.graphic.data",
        role: options.tokens.text.graphic.data,
        breakLongWords: true,
        normalizeWhitespace: true,
      }),
    );
  });
}

/** Paints a referral lane's status and registers its short-lived captions. */
export function ReferralStateCaption(options: Readonly<Props>): ReactNode {
  const collector = useTextFitCollector();
  if (collector && options.frame === 0) {
    _reportReachableStates({ collector, options });
  }
  return <FitText {..._getCaption({ options, state: options.state })} />;
}
