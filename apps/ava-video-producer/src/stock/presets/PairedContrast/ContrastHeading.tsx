import { Motion } from "../../../motion";
import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ContrastGeometry } from "./ContrastGeometry";
import type { Input } from "./PairedContrast.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
};
function _getHeadings({
  input,
  frame,
  tokens,
  motion,
  question,
  comparison,
}: {
  input: Input;
  frame: number;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  question: ReturnType<typeof useStockWrappedTextSlot>;
  comparison: ReturnType<typeof useStockWrappedTextSlot>;
}) {
  return [
    {
      text: input.question,
      slotContext: question,
      y: 56,
      fontSize: 24 as const,
      maxLines: 3,
      color: tokens.color.text,
      opacity: Motion.ramp({
        frame,
        at: 18,
        dur: motion.hero,
        easing: motion.reveal.easing,
      }),
    },
    {
      text: input.comparisonLabel,
      slotContext: comparison,
      y: 572,
      fontSize: 16 as const,
      maxLines: 2,
      color: tokens.color.textMuted,
      opacity: motion.reveal(frame, ContrastGeometry.captionAt),
    },
  ];
}

/** The same question and caption frame both alternatives. */
export function ContrastHeading({ frame, input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const question = useStockWrappedTextSlot("question");
  const comparison = useStockWrappedTextSlot("comparisonLabel");
  const headings = _getHeadings({
    input,
    frame,
    tokens,
    motion,
    question,
    comparison,
  });
  return (
    <g>
      {headings.map(({ opacity, ...label }, index) => {
        return (
          <g key={index} opacity={opacity} aria-label={label.text}>
            <FitText
              {...label}
              x={480}
              width={840}
              breakLongWords
              normalizeWhitespace
              anchor="middle"
            />
          </g>
        );
      })}
    </g>
  );
}
