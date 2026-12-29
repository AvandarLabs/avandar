import { Motion } from "../../../../motion";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getBriefLineRoom,
  getSheetBounds,
  LINE_SIZE,
  LINE_X,
  SHEET,
} from "../briefGeometryHelpers";
import { EnvelopeLabel } from "../EnvelopeLabel";
import { useEnvelopeLineWidth } from "../useEnvelopeLineWidth";
import { BriefLinePlaceholder } from "./BriefLinePlaceholder";
import type { Input } from "../SealedHandoff.schema";
import type { ReactNode } from "react";

/** How far the open sheet stands out of the envelope. */
const OPEN_Y = -54;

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
  const y = Motion.mix({ t: sheet, from: OPEN_Y, to: SHEET.y });
  const bounds = getSheetBounds(y);
  return (
    <g data-brief-content="retained">
      <SteadyRect
        data-brief-paper="intact"
        {...SHEET}
        y={y}
        fill={tokens.color.ground}
        stroke={tokens.color.line}
        strokeWidth={strokeWidth}
      />
      {input.brief.map(({ id, line }, index) => {
        const room = getBriefLineRoom({ index, sheetY: y });
        return (
          <g key={id} data-brief-line={id}>
            {input.showLabels ? (
              <EnvelopeLabel
                text={line}
                x={LINE_X}
                {...room}
                fittedSize={LINE_SIZE}
                {...{ canvasOffset, bounds }}
                slotId={`brief.${index}.line`}
                fieldPath={["brief", index, "line"]}
              />
            ) : (
              <BriefLinePlaceholder y={room.y} />
            )}
          </g>
        );
      })}
    </g>
  );
}
