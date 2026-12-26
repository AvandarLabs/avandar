import { Motion } from "../../../motion";
import { FitText } from "../../primitives/FitText/FitText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CONTRAST_FOOTER_TEXT } from "./ContrastRowLayout/getContrastRowLayout/getContrastRowLayout";
import type { Input } from "./PairedContrast.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  footerBaseline: number;
};
/** Frame the footer caption starts its reveal. */
const FOOTER_REVEAL_FRAME = 100;
/** Longest footer reveal, so the caption holds settled from f115. */
const MAX_FOOTER_REVEAL_FRAMES = 14;
function _getHeadings({
  frame,
  input,
  footerBaseline,
  color,
  motion,
}: Readonly<HeadingOptions>) {
  return [
    {
      field: "question",
      text: input.question,
      y: 56,
      width: 840,
      fontSize: 24 as const,
      maxLines: 3,
      color: color.text,
      opacity: Motion.ramp({
        frame,
        at: 18,
        dur: motion.hero,
        easing: motion.reveal.easing,
      }),
    },
    {
      field: "comparisonLabel",
      text: input.comparisonLabel,
      y: footerBaseline,
      width: CONTRAST_FOOTER_TEXT.width,
      fontSize: CONTRAST_FOOTER_TEXT.fontSize,
      maxLines: CONTRAST_FOOTER_TEXT.maxLines,
      color: color.textMuted,
      opacity: Motion.ramp({
        frame,
        at: FOOTER_REVEAL_FRAME,
        dur: Math.min(motion.reveal.duration, MAX_FOOTER_REVEAL_FRAMES),
        easing: motion.reveal.easing,
      }),
    },
  ];
}

/** The same question and caption frame both alternatives. */
export function ContrastHeading({
  frame,
  input,
  footerBaseline,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const headings = _getHeadings({
    frame,
    input,
    footerBaseline,
    color: tokens.color,
    motion,
  });
  return (
    <g>
      {headings.map(({ field, opacity, ...label }) => {
        return (
          <g key={field} opacity={opacity} aria-label={label.text}>
            <FitText
              {...label}
              fit={{
                slotId: field,
                fieldPath: [field],
                bounds: STOCK_TEXT_CANVAS,
              }}
              x={480}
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

type HeadingOptions = Props & {
  color: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["color"];
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
};
