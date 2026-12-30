import { RULER } from "../shelterPlaces.constants";
import { PlaceBoxes } from "./PlaceBoxes";
import { RulerPiece } from "./RulerPiece";
import { UsedPiece } from "./UsedPiece";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { ShelterPaints } from "../useShelterPaints";
import type { RulerParts } from "./getRulerParts";
import type { ReactNode } from "react";

type Props = {
  parts: RulerParts;
  numPlaces: number;
  frame: number;
  /** How much of the ruler the shares have filled. */
  filledWidth: number;
  /** How many places have a box of their own by now. */
  numCut: number;
  /** Whether the rest is told from the places. */
  isDivided: boolean;
  rulerTop: number;
  strokeWidth: number;
  /** The size of the number of places, where they are one piece. */
  fontSize: FitTextSize;
  paints: ShelterPaints;
};

/** The places that are cut, and what is still in one piece after them. */
export function RulerPieces({
  parts: { placeWidth, usedWidth, restLeft, restWidth, hasBoxes },
  numPlaces,
  frame,
  filledWidth,
  numCut,
  isDivided,
  rulerTop,
  strokeWidth,
  fontSize,
  paints: { sleeping, rest },
}: Readonly<Props>): ReactNode {
  const cutWidth = numCut * placeWidth;
  const isAllCut = numCut > 0 && numCut === numPlaces && restWidth === 0;
  const piece = { y: rulerTop, strokeWidth };
  return (
    <g data-area-ruler="">
      {isDivided || isAllCut ? undefined : (
        <RulerPiece
          {...piece}
          x={RULER.x + cutWidth}
          width={filledWidth - cutWidth}
          paint={sleeping}
        />
      )}
      {isDivided && restWidth > 0 ? (
        <RulerPiece
          data-rest-piece=""
          {...{ ...piece, x: restLeft, width: restWidth, paint: rest }}
        />
      ) : undefined}
      {isDivided && !hasBoxes && numPlaces > 0 ? (
        <UsedPiece
          {...{ numPlaces, frame, rulerTop, strokeWidth, fontSize }}
          {...{ width: usedWidth, paint: sleeping }}
        />
      ) : undefined}
      <PlaceBoxes
        {...{ placeWidth, rulerTop, strokeWidth }}
        numPlaces={numCut}
        paint={sleeping}
      />
    </g>
  );
}
