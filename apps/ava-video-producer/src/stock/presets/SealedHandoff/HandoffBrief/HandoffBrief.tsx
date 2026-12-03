import { Motion } from "../../../../motion";
import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SealedHandoffCheckedLabel } from "../SealedHandoffCheckedLabel";
import { BriefLinePlaceholder } from "./BriefLinePlaceholder";
import type { Input } from "../SealedHandoff.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
};
/**
 * The intact brief slides into its enclosure. Its text never fades to simulate
 * concealment.
 */
export function HandoffBrief({ frame, input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const y = Motion.mix({
    t: motion.reveal(frame, 36),
    from: -54,
    to: 16,
  });
  return (
    <g data-brief-content="retained">
      <StockRect
        data-brief-paper="intact"
        x={24}
        y={y}
        width={488}
        height={246}
        fill={tokens.color.ground}
        stroke={tokens.color.line}
      />
      {input.brief.map(({ id }, index) => {
        return (
          <g key={id} data-brief-line={id}>
            {input.showLabels ? (
              <SealedHandoffCheckedLabel
                slotId={`brief.${index}.line`}
                liveY={y + 24 + index * 48}
              />
            ) : (
              <BriefLinePlaceholder y={y} index={index} />
            )}
          </g>
        );
      })}
    </g>
  );
}
