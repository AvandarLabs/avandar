import { Motion } from "../../../motion";
import { FitText } from "../../primitives/FitText/FitText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./PairedContrast.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
};
/** The same question and caption frame both alternatives. */
export function ContrastHeading({ frame, input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const headings = _getHeadings({ frame, input, color: tokens.color, motion });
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

type HeadingOptions = Props & {
  color: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["color"];
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
};

function _getHeadings({
  frame,
  input,
  color,
  motion,
}: Readonly<HeadingOptions>) {
  return [
    {
      field: "question",
      text: input.question,
      y: 56,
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
      y: 572,
      fontSize: 16 as const,
      maxLines: 2,
      color: color.textMuted,
      opacity: motion.reveal(frame, 108),
    },
  ];
}
