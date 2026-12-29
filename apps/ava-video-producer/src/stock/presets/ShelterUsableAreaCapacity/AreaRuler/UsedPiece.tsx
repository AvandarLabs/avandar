import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { Figure } from "../AccountTable/Figure";
import { SHELTER_CUES, SHELTER_FADE_ENDS } from "../shelterCues.constants";
import { RULER } from "../shelterPlaces.constants";
import { RulerPiece } from "./RulerPiece";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { AreaPaint } from "../useShelterPaints";
import type { ReactNode } from "react";

type Props = {
  numPlaces: number;
  frame: number;
  width: number;
  rulerTop: number;
  fontSize: FitTextSize;
  strokeWidth: number;
  paint: AreaPaint;
};

/** All places as one piece with their number, where each is too narrow. */
export function UsedPiece({
  numPlaces,
  frame,
  width,
  rulerTop,
  fontSize,
  strokeWidth,
  paint,
}: Readonly<Props>): ReactNode {
  const { x, height } = RULER;
  return (
    <g data-used-piece={numPlaces}>
      <RulerPiece y={rulerTop} {...{ x, width, strokeWidth, paint }} />
      <CueFadeIn
        frame={frame}
        cue={SHELTER_CUES.places}
        last={SHELTER_FADE_ENDS.places}
        step="reveal"
      >
        <Figure
          figure={String(numPlaces)}
          x={x + width / 2}
          anchor="middle"
          middle={rulerTop + height / 2}
          width={width - 2 * strokeWidth}
          fontSize={fontSize}
          color={paint.ink}
          fit={{ slotId: "floorTiles.places", fieldPath: ["floorTiles"] }}
        />
      </CueFadeIn>
    </g>
  );
}
