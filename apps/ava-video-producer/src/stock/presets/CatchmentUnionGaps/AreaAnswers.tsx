import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CATCHMENT_CUES } from "./catchmentCues.constants";
import { BADGE } from "./catchmentPlaces.constants";
import { getAnswerCueFromIndex } from "./getAnswerCueFromIndex";
import { useAreaStyles } from "./useAreaStyles";
import type { Input } from "./CatchmentUnionGaps.schema";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  /** The areas around the home, by their places in the input. */
  areaIndexes: readonly number[];
  catchments: Input["catchments"];
  x: number;
  y: number;
  frame: number;
  accent: string;
};

/** The heaviest ring, so that two rings and the badge stay apart. */
const HEAVIEST = 2;
/** How far each half of a ring stands away from its middle. */
const HALF_SHIFT = 1.25;
/** How far the handles of a curve reach along a quarter of a circle. */
const QUARTER = 0.5523;

type Ring = ComponentProps<typeof SteadyShape>["shape"];
type RingOptions = Readonly<{
  x: number;
  y: number;
  index: number;
  numAnswers: number;
}>;

/** A whole ring for one of two areas, and half a ring for one of more. */
function _getRing({ x, y, index, numAnswers }: RingOptions): Ring {
  const isHalf = numAnswers > 2;
  const r = BADGE.answers[isHalf ? Math.floor(index / 2) : index];
  if (!isHalf) {
    return { kind: "circle", cx: x, cy: y, r };
  }
  const side = index % 2 === 0 ? -1 : 1;
  const start = x + side * HALF_SHIFT;
  const [near, far] = [start + side * QUARTER * r, start + side * r];
  const reach = QUARTER * r;
  return {
    kind: "path",
    d: [
      `M${start} ${y - r}`,
      `C${near} ${y - r} ${far} ${y - reach} ${far} ${y}`,
      `C${far} ${y + reach} ${near} ${y + r} ${start} ${y + r}`,
    ].join(""),
  };
}

/**
 * Every area that a home lies in answers around its one number, in the area's
 * own line. They leave when the home gets its one mark.
 */
export function AreaAnswers({
  areaIndexes,
  catchments,
  x,
  y,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const styles = useAreaStyles(accent);
  const strokeWidth = Math.min(useCappedStroke("emphasis"), HEAVIEST);
  const numAnswers = areaIndexes.length;
  return frame >= CATCHMENT_CUES.covered ? undefined : (
    <g>
      {areaIndexes.map((areaIndex, index) => {
        const { id } = catchments[areaIndex];
        return frame <
          getAnswerCueFromIndex({ index, numAnswers }) ? undefined : (
          <g key={id} data-area-answer={id}>
            <SteadyShape
              shape={_getRing({ x, y, index, numAnswers })}
              profile={sketch.shape}
              {...styles[areaIndex]}
              strokeWidth={strokeWidth}
            />
          </g>
        );
      })}
    </g>
  );
}
