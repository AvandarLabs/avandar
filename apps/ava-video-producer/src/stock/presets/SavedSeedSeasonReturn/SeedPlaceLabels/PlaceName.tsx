import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useQuietInk } from "../../../primitives/useQuietInk";
import { PlaceKey } from "./PlaceKey";
import { SEED_ROWS } from "./useSeedRows";
import type { SeedPlace } from "../getSeedTransfersFromBalances";
import type { Input } from "../SavedSeedSeasonReturn.schema";
import type { LabelRow } from "../SeedLabel/useLabelRow";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  place: SeedPlace;
  /** The field that the name comes from. */
  field: keyof Input["balanceLabels"];
  text: string;
  x: number;
  row: LabelRow;
  hasSeed: boolean;
};

/** The room of the key in front of a name. */
const KEY_WIDTH = 18;
/** The middle of small letters over their baseline, in type sizes. */
const MIDDLE = 0.36;

/** The name of a place and its key. Both step back while it holds no seed. */
export function PlaceName({
  field,
  text,
  row: { fontSize, y },
  ...placeKey
}: Readonly<Props>): ReactNode {
  const quietInk = useQuietInk();
  return (
    <>
      <PlaceKey {...placeKey} y={y - MIDDLE * fontSize} />
      <LabelInRoom
        {...SEED_ROWS.name}
        {...{ text, fontSize, y }}
        x={placeKey.x + KEY_WIDTH}
        color={placeKey.hasSeed ? undefined : quietInk}
        fit={{
          slotId: `balanceLabels.${field}`,
          fieldPath: ["balanceLabels", field],
        }}
      />
    </>
  );
}
