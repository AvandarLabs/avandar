import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Outcome } from "./getOutcomeFromRow";
import type { Point } from "./mapPlaces/mapPlaces.types";
import type { ReactNode } from "react";

type Props = {
  outcome: Outcome;
  numOutcomeRows: number;
  /** How many rows there are to count at most. */
  numRows: number;
  /** The end of its baseline. */
  at: Point;
};

/** The room beside four keys in a tray, and how much of it a digit takes. */
const ROOM = { width: 14.5, digit: 0.65 } as const;

/** How many rows have come to one outcome so far. */
export function OutcomeTally({
  outcome,
  numOutcomeRows,
  numRows,
  at: { x, y },
}: Readonly<Props>): ReactNode {
  const { body } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const envelopeTexts = Array.from({ length: numRows + 1 }, (_, number) => {
    return String(number);
  });
  return (
    <MeasuredSvgText
      role="body"
      fit={{
        slotId: `outcomes.${outcome}.count`,
        fieldPath: ["rows"],
        envelopeTexts,
      }}
    >
      <text
        data-outcome-count={numOutcomeRows}
        x={x}
        y={y}
        fontSize={Math.min(body.fontSize, ROOM.width / ROOM.digit)}
        fontWeight={body.fontWeight}
        fill={body.color}
        textAnchor="end"
      >
        {numOutcomeRows}
      </text>
    </MeasuredSvgText>
  );
}
