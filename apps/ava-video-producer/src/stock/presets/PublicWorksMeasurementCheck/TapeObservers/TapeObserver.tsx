import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TAPE_Y } from "../measurementLayout.constants";
import type { ReactNode } from "react";

type Props = {
  observerId: string;
  /** The hand that holds the tape. */
  hand: "left" | "right";
  handX: number;
  personX: number;
  accent: string;
};

/**
 * One observer with a hand on an end of the tape. The arm is level with the
 * tape, so the two make one line from observer to observer.
 */
export function TapeObserver({
  observerId,
  hand,
  handX,
  personX,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("emphasis");
  return (
    <g data-observer={observerId}>
      <g data-observer-figure={observerId}>
        <PersonGlyph x={personX} y={TAPE_Y} color={accent} omittedArms={hand} />
      </g>
      <g data-tape-hand={observerId}>
        <SteadyShape
          shape={{
            kind: "line",
            x1: personX,
            y1: TAPE_Y,
            x2: handX,
            y2: TAPE_Y,
          }}
          profile={sketch.shape}
          stroke={accent}
          strokeWidth={strokeWidth}
        />
      </g>
      <circle cx={handX} cy={TAPE_Y} r={4} fill={accent} />
    </g>
  );
}
