import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { HABITAT_CUES } from "../habitatCues.constants";
import { HABITAT_PLACES } from "../habitatPlaces.constants";
import { BalanceAreas } from "./BalanceAreas";
import { LandBand } from "./LandBand";
import { MovedLand } from "./MovedLand";
import type { LandBalance } from "../getLandBalance";
import type { Input } from "../HabitatCorridorReconnection.schema";
import type { HabitatType } from "../useHabitatType";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
  balance: LandBalance;
  input: Input;
  /** How much of the strip's land has moved to the habitat. */
  moved: number;
  type: HabitatType;
};

/** The region with the strip. Its sum shows when the land has moved. */
export function BalanceAfter({
  frame,
  accent,
  balance: { habitatAfter, habitatBefore, otherAfter, strip },
  input: { copy, landBoundaryHa: total, patches },
  moved,
  type,
}: Readonly<Props>): ReactNode {
  const { compare, moved: known, settled } = HABITAT_CUES;
  const areas = patches.map(({ areaHa }) => {
    return areaHa;
  });
  return (
    <>
      <CueFadeIn {...{ frame }} cue={compare} last={known} step="reveal">
        <LandBand
          {...{ accent, total }}
          owner="after"
          y={HABITAT_PLACES.band.afterY}
          habitat={habitatBefore + strip * moved}
        />
        <MovedLand
          from={habitatBefore / total}
          share={(strip * moved) / total}
        />
      </CueFadeIn>
      <CueFadeIn {...{ frame }} cue={known} last={settled} step="reveal">
        <BalanceAreas
          {...{ total }}
          owner="after"
          type={type.balance}
          unit={copy.areaUnit}
          parts={[...areas, strip]}
          habitat={habitatAfter}
          other={otherAfter}
        />
      </CueFadeIn>
    </>
  );
}
