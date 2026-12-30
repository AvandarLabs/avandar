import { BadgeNumber } from "./BadgeNumber";
import { BadgeOutline } from "./BadgeOutline";
import { getMarkFromHome } from "./getMarkFromHome";
import { useNumberLayout } from "./useNumberLayout";
import type { Home } from "./getHomesFromInput";
import type { ReactNode } from "react";

type Props = {
  home: Home;
  index: number;
  x: number;
  y: number;
  frame: number;
  accent: string;
  isHatched: boolean;
  place: "map" | "list";
};

/**
 * The number of a home. The same number on the map and in the list gets the
 * same mark on the same frame.
 */
export function HomeBadge({
  home,
  index,
  x,
  y,
  frame,
  accent,
  isHatched,
  place,
}: Readonly<Props>): ReactNode {
  const { freeLine } = useNumberLayout({ index, y });
  const mark = getMarkFromHome({ home, frame });
  const key = `${place}-${home.id}`;
  const isGapInList = mark === "outside" && place === "list";
  return (
    <g
      data-badge={key}
      data-covered-mark={mark === "covered" ? key : undefined}
      data-outside-mark={mark === "outside" ? key : undefined}
      data-uncovered-emphasis={isGapInList ? home.id : undefined}
    >
      <BadgeOutline
        {...{ x, y, freeLine, accent, mark, isHatched }}
        on={place === "map" ? "surface" : "ground"}
      />
      <BadgeNumber
        {...{ index, x, y }}
        slot={place === "map" ? "badge" : "index"}
      />
    </g>
  );
}
