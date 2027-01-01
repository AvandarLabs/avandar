import { cacheByOwnerAndContent } from "../../caching/cacheByOwnerAndContent/cacheByOwnerAndContent";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCaseAccents } from "./getCaseAccents";
import { getChipSides, type ChipSide } from "./getChipSides";
import { getGlobePlaces, type GlobePlace } from "./getGlobePlaces";
import { getGlobeSweep } from "./getGlobeSweep";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./FictionalConflictGlobe.schema";

/** One supplied case with everything that is drawn of it at one frame. */
export type GlobeCase = {
  incident: Input["incidents"][number];
  index: number;
  place: GlobePlace;
  /** Undefined off view and where the globe has no room for a chip. */
  side: ChipSide | undefined;
  /** From 0 to 1. */
  accent: number;
};

type SweepInput = Pick<Input, "incidents" | "longitudeSweep">;

/** Every view of the sweep, with the side each chip takes in it. */
function _makeSweepViews(
  motion: VideoMotion,
  { incidents, longitudeSweep }: SweepInput,
): { views: GlobePlace[][]; sides: ReturnType<typeof getChipSides> } {
  const sweep = getGlobeSweep({ longitudeSweep, motion });
  const views = Array.from(
    { length: sweep.end - sweep.start + 1 },
    (_, index) => {
      return getGlobePlaces({
        incidents,
        longitude: sweep.getLongitude(sweep.start + index),
      });
    },
  );
  return { views, sides: getChipSides(views) };
}

/** A clip turns the globe once, so all of its frames share the views. */
const getSweepViews = cacheByOwnerAndContent(_makeSweepViews);

/**
 * The view of the globe at one frame and its cases in list order, for
 * `FictionalConflictGlobe`. The sides of the chips are settled for the whole
 * sweep at once, so a frame looks the same however it is reached.
 */
export function useGlobeCases({
  input: { incidents, longitudeSweep, showLabels },
  frame,
}: Readonly<{ input: Input; frame: number }>): {
  longitude: number;
  cases: GlobeCase[];
} {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const sweep = getGlobeSweep({ longitudeSweep, motion });
  const { views, sides } = getSweepViews(motion, { incidents, longitudeSweep });
  const longitude = sweep.getLongitude(frame);
  const lastView = views.length - 1;
  const view = Math.min(Math.max(0, Math.floor(frame - sweep.start)), lastView);
  const accents = getCaseAccents({
    opening: views[0],
    final: views[lastView],
    finalSides: sides.map((sidesOfCase) => {
      return sidesOfCase[lastView];
    }),
    sweepEnd: sweep.end,
    frame,
    motion,
  });
  return {
    longitude,
    cases: getGlobePlaces({ incidents, longitude }).map((place, index) => {
      return {
        incident: incidents[index],
        index,
        place,
        side: showLabels && place.isFront ? sides[index][view] : undefined,
        accent: accents[index],
      };
    }),
  };
}
