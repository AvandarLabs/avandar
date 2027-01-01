import { getSitePlaces } from "./getSitePlaces";
import { getSlotCuesFromIndex } from "./getSlotCuesFromIndex";
import { SiteBadge } from "./SiteBadge";
import { SiteDots } from "./SiteDots";
import type { Site } from "./getSitesFromInput";
import type { Input } from "./StratifiedSpatialSample.schema";
import type { ReactNode } from "react";

type Props = {
  sites: readonly Site[];
  strata: Input["strata"];
  frame: number;
  accent: string;
};

/**
 * Every eligible site on its exact point, with its number beside it. Sites on
 * one point share the dot and have a number each.
 */
export function SitesOnMap({
  sites,
  strata,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { badges, leaders } = getSitePlaces({ sites: [...sites], strata });
  return (
    <g>
      <SiteDots {...{ leaders, accent }} />
      {sites.map(({ id, isSelected, stratumIndex }, index) => {
        const { rings } = getSlotCuesFromIndex(stratumIndex);
        return (
          <g key={id} data-map-site={id}>
            <SiteBadge
              {...{ id, index, accent }}
              {...badges[index]}
              isRinged={isSelected && frame >= rings}
              place="map"
            />
          </g>
        );
      })}
    </g>
  );
}
