import { Motion } from "../../../../motion";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EnvelopeLabel } from "../EnvelopeLabel";
import { useEnvelopeLineWidth } from "../useEnvelopeLineWidth";
import { BriefLinePlaceholder } from "./BriefLinePlaceholder";
import type { Input } from "../SealedHandoff.schema";
import type { ReactNode } from "react";

/** The distance from one line of the brief to the next. */
const LINE_PITCH = 48;
/** How far a line that breaks in two may reach under its first baseline. */
const LINE_DEPTH = 30;

type Props = {
  canvasOffset: { x: number; y: number };
  /** How far the sheet has slid in, from 0 to 1. */
  sheet: number;
  input: Input;
};
/**
 * The intact brief slides into its enclosure. Its text never fades to simulate
 * concealment.
 */
export function HandoffBrief(props: Readonly<Props>): ReactNode {
  const { sheet, input, canvasOffset } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useEnvelopeLineWidth();
  const y = Motion.mix({ t: sheet, from: -54, to: 16 });
  const paper = { x: 24, y, width: 488, height: 246 };
  const bounds = {
    x: paper.x + 0.5,
    y: paper.y + 0.5,
    width: paper.width - 1,
    height: paper.height - 1,
  };
  return (
    <g data-brief-content="retained">
      <SteadyRect
        data-brief-paper="intact"
        {...paper}
        fill={tokens.color.ground}
        stroke={tokens.color.line}
        strokeWidth={strokeWidth}
      />
      {input.brief.map(({ id, line }, index) => {
        const baseline = y + 24 + index * LINE_PITCH;
        return (
          <g key={id} data-brief-line={id}>
            {input.showLabels ? (
              <EnvelopeLabel
                text={line}
                x={36}
                y={baseline}
                bottom={baseline + LINE_DEPTH}
                {...{ fittedSize: 14, canvasOffset, bounds }}
                slotId={`brief.${index}.line`}
                fieldPath={["brief", index, "line"]}
              />
            ) : (
              <BriefLinePlaceholder y={baseline} />
            )}
          </g>
        );
      })}
    </g>
  );
}
