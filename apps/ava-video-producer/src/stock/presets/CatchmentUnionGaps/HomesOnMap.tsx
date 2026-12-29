import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { AreaAnswers } from "./AreaAnswers";
import { getHomePlaces } from "./getHomePlaces";
import { getWitnessFromHomes } from "./getWitnessFromHomes";
import { HomeBadge } from "./HomeBadge";
import { HomeDots } from "./HomeDots";
import { HomeLine } from "./HomeLine";
import type { Input } from "./CatchmentUnionGaps.schema";
import type { Home } from "./getHomesFromInput";
import type { ReactNode } from "react";

type Props = {
  homes: readonly Home[];
  catchments: Input["catchments"];
  frame: number;
  accent: string;
  isHatched: boolean;
};

/**
 * Every home on its exact point, with its number beside it. Homes on one
 * point have a number each.
 */
export function HomesOnMap({
  homes,
  catchments,
  frame,
  accent,
  isHatched,
}: Readonly<Props>): ReactNode {
  const quiet = useQuietLineColor({ accent, on: "surface" });
  const { points, badges, leaders } = getHomePlaces({
    households: [...homes],
    catchments,
  });
  const witness = getWitnessFromHomes(homes);
  return (
    <g>
      {leaders.map((leader) => {
        const key = `${leader.from.x} ${leader.from.y}`;
        return <HomeLine key={key} {...leader} color={quiet} />;
      })}
      <HomeDots {...{ homes, points }} fill={quiet} />
      {homes.map((home, index) => {
        return (
          <g key={home.id} data-map-home={home.id}>
            <HomeBadge
              {...{ home, index, frame, accent, isHatched }}
              {...badges[index]}
              place="map"
            />
            {home === witness ? (
              <AreaAnswers
                {...{ catchments, frame, accent }}
                {...badges[index]}
                areaIndexes={home.areaIndexes}
              />
            ) : undefined}
          </g>
        );
      })}
    </g>
  );
}
