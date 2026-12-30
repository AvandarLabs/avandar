import { RULER } from "../shelterPlaces.constants";
import { RulerPiece } from "./RulerPiece";
import type { AreaPaint } from "../useShelterPaints";
import type { ReactNode } from "react";

type Props = {
  numPlaces: number;
  /** How long each place is on the ruler. */
  placeWidth: number;
  rulerTop: number;
  strokeWidth: number;
  paint: AreaPaint;
};

/** One box for each place that is cut, from the start of the ruler on. */
export function PlaceBoxes({
  numPlaces,
  placeWidth,
  rulerTop,
  strokeWidth,
  paint,
}: Readonly<Props>): ReactNode {
  return Array.from({ length: numPlaces }, (_, index) => {
    return (
      <RulerPiece
        key={index}
        data-place={index}
        x={RULER.x + index * placeWidth}
        y={rulerTop}
        width={placeWidth}
        {...{ strokeWidth, paint }}
      />
    );
  });
}
