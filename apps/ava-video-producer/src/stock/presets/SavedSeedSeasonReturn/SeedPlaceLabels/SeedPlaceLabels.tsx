import { SEED_CUES } from "../seedCues.constants";
import { SEED_PLACES } from "../seedPlaces.constants";
import { PlaceLabel } from "./PlaceLabel";
import type { SeedLedger } from "../getSeedLedger";
import type { SeedPlace } from "../getSeedTransfersFromBalances";
import type { Input } from "../SavedSeedSeasonReturn.schema";
import type { SeedRows } from "./useSeedRows";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  frame: number;
  input: Input;
  placed: SeedLedger["placed"];
  rows: SeedRows;
};

const { bed, jar, mat, tray } = SEED_PLACES;
const COLUMNS: ReadonlyArray<{ place: SeedPlace; x: number }> = [
  { place: "used", x: mat.x },
  { place: "stored", x: jar.left },
  { place: "sown", x: bed.left },
  { place: "lost", x: tray.left },
];

/** The name of a place on this frame. The mat has none before the split. */
function _getNameField({
  place,
  frame,
}: Readonly<{ place: SeedPlace; frame: number }>):
  | keyof Input["balanceLabels"]
  | undefined {
  const fields = {
    used: frame < SEED_CUES.split ? undefined : ("currentUse" as const),
    stored:
      frame < SEED_CUES.sown ? ("reserved" as const) : ("remaining" as const),
    lost: "storageLoss" as const,
    sown: "sown" as const,
  };
  return fields[place];
}

/**
 * What lies in each place, and what the place is for. The name of a place
 * without seed steps back, and it says no amount before one is known.
 */
export function SeedPlaceLabels({
  frame,
  placed,
  ...label
}: Readonly<Props>): ReactNode {
  return COLUMNS.map(({ place, x }) => {
    return (
      <PlaceLabel
        key={place}
        {...label}
        {...{ place, x }}
        hundredths={placed[place]}
        field={_getNameField({ place, frame })}
      />
    );
  });
}
