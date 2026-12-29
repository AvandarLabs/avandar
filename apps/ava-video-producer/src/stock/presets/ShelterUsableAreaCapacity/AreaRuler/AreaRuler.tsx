import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { useCappedStroke } from "../../../primitives/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCapacityFromFloorTiles } from "../getCapacityFromFloorTiles";
import { SHELTER_CUES } from "../shelterCues.constants";
import { getAreaShares } from "./getAreaShares";
import { getRulerParts } from "./getRulerParts";
import { MovingShare } from "./MovingShare";
import { RestWords } from "./RestWords";
import { RulerPieces } from "./RulerPieces";
import type { ShelterLayout } from "../shelterLayout/shelterLayout.types";
import type { Input } from "../ShelterUsableAreaCapacity.schema";
import type { ShelterPaints } from "../useShelterPaints";
import type { AreaShare } from "./getAreaShares";
import type { ReactNode } from "react";
import { propLte } from "@avandar/utils";

type Props = {
  input: Input;
  frame: number;
  layout: ShelterLayout;
  paints: ShelterPaints;
};

/** How long a share is on its way: as the theme says, within these limits. */
const TRAVEL = { frames: 16, least: 6, most: 20 };
/** Frames from one share to the next, before the theme scales them. */
const STEP = 4;
/** Before its cue a cut sets out, so that the cue frame shows the first. */
const LEAD = 0.25;

/** How many places are cut from the ruler on a frame, one after another. */
function useNumCut({
  frame,
  numPlaces,
}: Readonly<{ frame: number; numPlaces: number }>): number {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { divide, divided } = SHELTER_CUES;
  const progress = getSteadyProgress({
    frame,
    from: divide - LEAD,
    to: Math.min(divide + motion.scale(divided - divide), divided),
    easing: (share) => {
      return share;
    },
  });
  return Math.ceil(progress * numPlaces);
}

/** The shares of the sleeping tiles on their way, in the theme's time. */
function useAreaShares(input: Input): AreaShare[] {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { frames, least, most } = TRAVEL;
  return getAreaShares({
    floorTiles: input.floorTiles,
    travel: Math.min(Math.max(motion.scale(frames), least), most),
    stagger: motion.scaleStagger(STEP) || 0,
  });
}

/**
 * The usable area as one length. The share of each sleeping tile makes it
 * longer. Then the whole places are cut from it, and what is left turns quiet.
 */
export function AreaRuler({
  input,
  frame,
  layout,
  paints,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const shares = useAreaShares(input);
  const { equivalents: numPlaces } = getCapacityFromFloorTiles(input);
  const numCut = useNumCut({ frame, numPlaces });
  const { rulerTop, used: fontSize } = layout;
  const isRough = sketch.box.roughness > 0;
  const parts = getRulerParts({ input, line: strokeWidth, isRough });
  const numLanded = shares.filter(propLte("lands", frame)).length;
  return (
    <g>
      {shares.map((share) => {
        return frame >= share.lands ? undefined : (
          <MovingShare
            key={share.id}
            {...{ share, frame, rulerTop, strokeWidth }}
            width={parts.tileWidth}
            paint={paints.sleeping}
          />
        );
      })}
      {numLanded === 0 ? undefined : (
        <RulerPieces
          {...{ parts, numPlaces, frame, rulerTop, strokeWidth, fontSize }}
          filledWidth={numLanded * parts.tileWidth}
          numCut={parts.hasBoxes ? numCut : 0}
          isDivided={frame >= SHELTER_CUES.divided}
          paints={paints}
        />
      )}
      {parts.restWidth > 0 ? (
        <RestWords {...{ input, frame, layout }} />
      ) : undefined}
    </g>
  );
}
