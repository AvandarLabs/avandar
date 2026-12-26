import { Motion } from "../../../../motion";
import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EnvelopeLabel } from "../EnvelopeLabel";
import { BriefLinePlaceholder } from "./BriefLinePlaceholder";
import type { Input } from "../SealedHandoff.schema";
import type { ReactNode } from "react";

type Props = {
  canvasOffset: { x: number; y: number };
  frame: number;
  input: Input;
};
/**
 * The intact brief slides into its enclosure. Its text never fades to simulate
 * concealment.
 */
export function HandoffBrief(props: Readonly<Props>): ReactNode {
  const { frame, input, canvasOffset } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const y = Motion.mix({ t: motion.reveal(frame, 36), from: -54, to: 16 });
  const paper = { x: 24, y, width: 488, height: 246 };
  const bounds = {
    x: paper.x + 0.5,
    y: paper.y + 0.5,
    width: paper.width - 1,
    height: paper.height - 1,
  };
  return (
    <g data-brief-content="retained">
      <StockRect
        data-brief-paper="intact"
        {...paper}
        fill={tokens.color.ground}
        stroke={tokens.color.line}
      />
      {input.brief.map(({ id, line }, index) => {
        return (
          <g key={id} data-brief-line={id}>
            {input.showLabels ? (
              <EnvelopeLabel
                text={line}
                x={36}
                y={y + 24 + index * 48}
                {...{ fittedSize: 14, canvasOffset, bounds }}
                slotId={`brief.${index}.line`}
                fieldPath={["brief", index, "line"]}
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
