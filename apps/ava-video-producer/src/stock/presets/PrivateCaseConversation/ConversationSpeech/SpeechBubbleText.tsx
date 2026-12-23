import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useConversationLine } from "../useConversationLine";
import { getSpeechBubble } from "./getSpeechBubble";
import { useSpeechText, type SpeechText } from "./useSpeechText";
import type { ReactNode } from "react";

type Props = SpeechText & {
  /** The speaker's place, and how far down the tail reaches. */
  speaker: { x: number; tailY: number };
  /** The outline's colour. */
  color: string;
};

/** What someone says, in a bubble as large as the text over their seat. */
export function SpeechBubbleText({
  speaker,
  color,
  ...speech
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const line = useConversationLine("speech");
  const fitted = useSpeechText(speech);
  if (!fitted || !speech.text.trim()) {
    return <PaintedFitText fitted={fitted} />;
  }
  const { d, textX, textY } = getSpeechBubble({
    fitted,
    speaker,
    sides: speech.sides,
    corner: scales.corner(tokens.corner.card),
  });
  return (
    <g>
      <SteadyShape
        shape={{ kind: "path", d }}
        profile={tokens.sketch.shape}
        fill={tokens.color.surface}
        stroke={color}
        strokeWidth={line}
      />
      <PaintedFitText fitted={fitted} position={{ x: textX, y: textY }} />
    </g>
  );
}
