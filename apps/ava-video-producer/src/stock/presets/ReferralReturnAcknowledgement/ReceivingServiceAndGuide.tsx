import { ReferralLane } from "./ReferralLane/ReferralLane";
import { ReferralReturnCheckedLabel } from "./ReferralReturnCheckedLabel";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ReferralReturnAcknowledgement.schema";
import type { ReactNode } from "react";

/** Explicit referral facts and local frame. */
export type ParentProps = GraphicProps & { input: Input };

type Props = {
  input: Readonly<ParentProps>["input"];
  frame: Readonly<ParentProps>["frame"];
  accent: Readonly<ParentProps>["accent"];
};

/** Renders the receiving service and guide in authored paint order. */
export function ReceivingServiceAndGuide(options: Readonly<Props>): ReactNode {
  return (
    <>
      <ReferralReturnCheckedLabel
        slotId="services.receiving"
        text={options.input.services.receiving}
      />
      {options.input.referrals.map((referral, index) => {
        return (
          <ReferralLane
            key={referral.id}
            referral={referral}
            index={index}
            frame={options.frame}
            input={options.input}
            accent={options.accent}
          />
        );
      })}
    </>
  );
}
