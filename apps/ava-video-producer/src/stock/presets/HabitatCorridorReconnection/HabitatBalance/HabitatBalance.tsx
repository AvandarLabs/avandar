import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getLandBalance } from "../getLandBalance";
import { HABITAT_PLACES } from "../habitatPlaces.constants";
import { BalanceAfter } from "./BalanceAfter";
import { BalanceAreas } from "./BalanceAreas";
import { BalanceKeys } from "./BalanceKeys";
import { LandBand } from "./LandBand";
import type { Input } from "../HabitatCorridorReconnection.schema";
import type { HabitatType } from "../useHabitatType";
import type { ReactNode } from "react";
import { prop } from "@avandar/utils";

type Props = {
  frame: number;
  accent: string;
  input: Input;
  /** How much of the strip's land has moved to the habitat. */
  moved: number;
  type: HabitatType;
};

const { beforeY } = HABITAT_PLACES.band;

/**
 * One region, divided before and after the strip. Both bands have the same
 * scale, and the land of the strip only moves from one part to the other.
 */
export function HabitatBalance({
  frame,
  accent,
  input,
  moved,
  type,
}: Readonly<Props>): ReactNode {
  const { alpha } = GraphicThemeHooks.useGraphicTokens();
  const { copy, landBoundaryHa, patches } = input;
  const balance = getLandBalance(input);
  const { habitatBefore } = balance;
  return (
    <g
      data-land-balance="true"
      data-habitat-before={habitatBefore}
      data-habitat-after={balance.habitatAfter}
      data-other-after={balance.otherAfter}
    >
      <BalanceKeys {...{ accent, copy }} type={type.label} />
      <BalanceAreas
        owner="before"
        type={type.balance}
        unit={copy.areaUnit}
        total={landBoundaryHa}
        parts={patches.map(prop("areaHa"))}
        habitat={habitatBefore}
        other={balance.otherBefore}
      />
      <LandBand
        {...{ accent }}
        owner="before"
        y={beforeY}
        habitat={habitatBefore}
        total={landBoundaryHa}
        opacity={alpha.guide}
      />
      <BalanceAfter {...{ frame, accent, balance, input, moved, type }} />
    </g>
  );
}
