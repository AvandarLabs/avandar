import { propEq } from "@avandar/utils";
import { Motion } from "../../../../motion";
import { SEED_CUES } from "../seedCues.constants";
import { SEED_PLACES } from "../seedPlaces.constants";
import type { SeedTransfer } from "../getSeedTransfersFromBalances";
import type { Point } from "./getCarryPoint";
import type { GetProgress } from "./useSeedScene";

type LidMove = { from: number; longest: number; usual: number; to: Point };

const { closed, openLeft, openRight } = SEED_PLACES.lid;
/** The lid is off this long before a loss is picked up. */
const OPENING_FOR_LOSS = 14;

/** The moves of the lid, each from where the one before has left it. */
function _getLidMoves(transfers: readonly SeedTransfer[]): LidMove[] {
  const has = (place: SeedTransfer["place"]) => {
    return transfers.some(propEq("place", place));
  };
  const { storage, spoiled, cleared, planting, emptied } = SEED_CUES;
  return [
    ...(has("stored")
      ? [{ from: storage, usual: 6, longest: 7, to: closed }]
      : []),
    ...(has("lost")
      ? [
          {
            from: spoiled - OPENING_FOR_LOSS,
            usual: 7,
            longest: 8,
            to: openLeft,
          },
          { from: cleared, usual: 7, longest: 8, to: closed },
        ]
      : []),
    ...(has("sown")
      ? [
          { from: planting, usual: 8, longest: 10, to: openLeft },
          { from: emptied, usual: 6, longest: 7, to: closed },
        ]
      : []),
  ];
}

/**
 * The upper left corner of the lid. It lies beside the jar while something is
 * put in or taken out, and never on the side where that passes. Without a
 * reason to open it, it stays on the jar.
 */
export function getLidPlace({
  transfers,
  getProgress,
  scale,
}: Readonly<{
  transfers: readonly SeedTransfer[];
  getProgress: GetProgress;
  /** The theme's length for a usual number of frames. */
  scale: (numFrames: number) => number;
}>): Point {
  const start: Point = transfers.length > 0 ? openRight : closed;
  return _getLidMoves(transfers).reduce(
    (place, { from, usual, longest, to }) => {
      const length = Math.min(scale(usual), longest);
      const t = getProgress({ from, to: from + length });
      return {
        x: Motion.mix({ t, from: place.x, to: to.x }),
        y: Motion.mix({ t, from: place.y, to: to.y }),
      };
    },
    start,
  );
}
