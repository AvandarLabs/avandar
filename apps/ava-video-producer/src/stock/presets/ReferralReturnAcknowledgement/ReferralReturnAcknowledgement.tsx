import { SketchedShape } from "../../primitives/SketchedShape";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getReferralReturnAcknowledgementTextSlots } from "./getReferralReturnAcknowledgementTextSlots/getReferralReturnAcknowledgementTextSlots";
import { ReceivingServiceAndGuide } from "./ReceivingServiceAndGuide";
import { ReferralLedger } from "./ReferralLedger/ReferralLedger";
import { ReferralReturnCheckedLabel } from "./ReferralReturnCheckedLabel";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ReferralReturnAcknowledgement.schema";
import type { ReactNode } from "react";

/** Explicit referral facts and local frame. */
export type Props = GraphicProps & { input: Input };

/** Attendance travels outward while independent communication returns. */
export function ReferralReturnAcknowledgement({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getReferralReturnAcknowledgementTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g opacity={motion.ramp(frame, 12, motion.hero, motion.reveal.easing)}>
        <ReferralReturnCheckedLabel
          slotId="sceneLabel"
          text={input.sceneLabel}
        />
        <SketchedShape
          shape={{
            kind: "path",
            d: "M70 138 V74 H325 V138 M570 138 V74 H890 V138",
          }}
          profile={tokens.sketch.shape}
          stroke={tokens.color.line}
          fill="none"
        />
        <ReferralReturnCheckedLabel
          slotId="services.referring"
          text={input.services.referring}
        />
        <ReceivingServiceAndGuide input={input} frame={frame} accent={accent} />
        {input.showLedger ? (
          <ReferralLedger input={input} frame={frame} />
        ) : undefined}
      </g>
    </StockTextSlotsContext.Provider>
  );
}
