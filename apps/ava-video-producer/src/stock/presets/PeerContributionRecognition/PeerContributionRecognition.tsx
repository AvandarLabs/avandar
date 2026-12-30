import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { Colleague } from "./RecognitionPeople/Colleague";
import { Maker } from "./RecognitionPeople/Maker";
import { Acknowledgment } from "./RecognitionWords/Acknowledgment";
import { CreditThread } from "./RecognitionWorks/CreditThread";
import { Works } from "./RecognitionWorks/Works";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PeerContributionRecognition.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & {
  input: Input;
};

/**
 * A colleague touches one piece of work, turns to whoever made it and thanks
 * them. The work never moves, and the credit ends at its maker's name.
 */
export function PeerContributionRecognition({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { accentAlt } = GraphicThemeHooks.useGraphicTokens().color;
  const { people, acknowledgment, exampleLabel } = input;
  return (
    <g>
      <LabelSlots
        fits={[{ slotId: "exampleLabel", fieldPath: ["exampleLabel"] }]}
        labels={[[exampleLabel, 60, 560, 840, 14, 2]]}
      />
      <Works {...{ input, frame, accent }} />
      <CreditThread {...{ input, frame, accent }} />
      <Acknowledgment
        acknowledgment={acknowledgment}
        frame={frame}
        color={accentAlt}
      />
      <Maker {...{ people, frame, accent }} />
      <Colleague input={input} frame={frame} color={accentAlt} />
    </g>
  );
}
