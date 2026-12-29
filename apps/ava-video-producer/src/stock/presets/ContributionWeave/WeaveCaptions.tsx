import { FitText } from "../../primitives/FitText/FitText";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./ContributionWeave.schema";
import type { ReactNode } from "react";

type Props = { copy: Input["copy"]; frame: number };
const TEXT = {
  x: 480,
  width: 850,
  maxLines: 2,
  anchor: "middle" as const,
  breakLongWords: true,
  normalizeWhitespace: true,
} satisfies Pick<
  Parameters<typeof FitText>[0],
  | "x"
  | "width"
  | "maxLines"
  | "anchor"
  | "breakLongWords"
  | "normalizeWhitespace"
>;
/** Result copy remains independent from each contribution's band label. */
export function WeaveCaptions({ copy, frame }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g>
      {frame >= 112 ? (
        <g
          data-weave-result="woven"
          opacity={getSteadyProgress({
            frame,
            from: 111,
            to: 124,
            easing: motion.reveal.easing,
          })}
        >
          <FitText
            {...TEXT}
            text={copy.result}
            y={535}
            fontSize={18}
            fit={{
              slotId: "copy.result",
              fieldPath: ["copy", "result"],
              bounds: STOCK_TEXT_CANVAS,
            }}
          />
        </g>
      ) : undefined}
      <FitText
        {...TEXT}
        text={copy.example}
        fit={{
          slotId: "copy.example",
          fieldPath: ["copy", "example"],
          bounds: STOCK_TEXT_CANVAS,
        }}
        y={580}
        fontSize={12}
        color={tokens.color.textMuted}
      />
    </g>
  );
}
