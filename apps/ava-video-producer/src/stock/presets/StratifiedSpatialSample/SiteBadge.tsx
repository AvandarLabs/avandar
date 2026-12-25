import { BadgeNumber } from "./BadgeNumber";
import { BadgeOutline } from "./BadgeOutline";
import { useNumberLayout } from "./useNumberLayout";
import type { ReactNode } from "react";

type Props = {
  id: string;
  index: number;
  x: number;
  y: number;
  accent: string;
  /** Whether its site was selected by now. */
  isRinged: boolean;
  place: "map" | "list";
};

/** The number of a site, the same on the map and in the list. */
export function SiteBadge({
  id,
  index,
  x,
  y,
  accent,
  isRinged,
  place,
}: Readonly<Props>): ReactNode {
  const { freeLine } = useNumberLayout({ index, y });
  const isOnMap = place === "map";
  return (
    <g
      data-badge={`${place}-${id}`}
      data-site-ring={isRinged && isOnMap ? id : undefined}
      data-site-row-ring={isRinged && !isOnMap ? id : undefined}
    >
      <BadgeOutline
        {...{ x, y, freeLine, accent, isRinged }}
        on={isOnMap ? "surface" : "ground"}
      />
      <BadgeNumber {...{ index, x, y }} slot={isOnMap ? "badge" : "key"} />
    </g>
  );
}
