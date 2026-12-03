import { ReferralReturnCheckedLabel } from "../ReferralReturnCheckedLabel";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { getReferralLaneStateFromFrame } from "../getReferralLaneStateFromFrame";
import type { Input } from "../ReferralReturnAcknowledgement.schema";
import type { ReactNode } from "react";

type ParentProps = {
  referral: Input["referrals"][number];
  index: number;
  frame: number;
  input: Input;
  accent: string;
};

type Props = {
  index: Readonly<ParentProps>["index"];
  input: Readonly<ParentProps>["input"];
  accent: Readonly<ParentProps>["accent"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  state: ReturnType<typeof getReferralLaneStateFromFrame>["state"];
};

/** Renders the referral state caption in authored paint order. */
export function ReferralStateCaption(options: Readonly<Props>): ReactNode {
  return (
    <ReferralReturnCheckedLabel
      slotId={`referrals.${options.index}.stateCaption`}
      text={options.input.copy[options.state]}
      color={
        options.state === "closed"
          ? options.accent
          : options.tokens.color.textMuted
      }
    />
  );
}
