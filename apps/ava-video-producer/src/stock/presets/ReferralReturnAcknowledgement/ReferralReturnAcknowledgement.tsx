import { FitText } from "../../primitives/FitText/FitText";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ReceivingServiceAndGuide } from "./ReceivingServiceAndGuide";
import { ReferralLedger } from "./ReferralLedger/ReferralLedger";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ReferralReturnAcknowledgement.schema";
import type { ReactNode } from "react";

const SERVICE_OUTLINE = {
  kind: "path",
  d: "M70 138 V74 H325 V138 M570 138 V74 H890 V138",
} as const;
const SCENE_FIT = { slotId: "sceneLabel", fieldPath: ["sceneLabel"] };
const SERVICE_FIT = {
  slotId: "services.referring",
  fieldPath: ["services", "referring"],
  bounds: { x: 70.5, y: 74.5, width: 254, height: 63.5 },
};

/** Explicit referral facts and local frame. */
export type Props = GraphicProps & { input: Input };

/** Attendance travels outward while independent communication returns. */
export function ReferralReturnAcknowledgement(
  props: Readonly<Props>,
): ReactNode {
  const { input, frame } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g opacity={motion.ramp(frame, 12, motion.hero, motion.reveal.easing)}>
      <FitText
        text={input.sceneLabel}
        fit={SCENE_FIT}
        x={50}
        y={38}
        width={850}
        fontSize={14}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
      />
      <SketchedShape
        shape={SERVICE_OUTLINE}
        profile={tokens.sketch.shape}
        stroke={tokens.color.line}
        fill="none"
      />
      <FitText
        text={input.services.referring}
        fit={SERVICE_FIT}
        x={85}
        y={95}
        width={230}
        fontSize={16}
        maxLines={3}
        breakLongWords
        normalizeWhitespace
      />
      <ReceivingServiceAndGuide {...props} />
      {input.showLedger ? (
        <ReferralLedger input={input} frame={frame} />
      ) : undefined}
    </g>
  );
}
