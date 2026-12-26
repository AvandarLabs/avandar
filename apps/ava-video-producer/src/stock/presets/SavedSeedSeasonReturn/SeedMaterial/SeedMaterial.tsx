import { SEED_CUES } from "../seedCues.constants";
import { SEED_PLACES } from "../seedPlaces.constants";
import { SeedBand } from "./SeedBand";
import type { SeedPlace } from "../getSeedTransfersFromBalances";
import type { SeedShare } from "../useSeedScene/seedShareHelpers";
import type { ReactNode } from "react";

type Props = { frame: number; shares: readonly SeedShare[] };

const MARKS: Record<SeedPlace, `data-${string}`> = {
  used: "data-seed-current",
  stored: "data-seed-remaining",
  lost: "data-seed-loss",
  sown: "data-seed-sown",
};

/** The harvest, in as many parts as it has been split into by now. */
export function SeedMaterial({ frame, shares }: Readonly<Props>): ReactNode {
  return shares.map(({ place, x, y, width }) => {
    return (
      <SeedBand
        key={place}
        {...{ place, x, y, width }}
        height={SEED_PLACES.band.height}
        isWhole={frame < SEED_CUES.split}
        marks={{ [MARKS[place]]: "" }}
      />
    );
  });
}
