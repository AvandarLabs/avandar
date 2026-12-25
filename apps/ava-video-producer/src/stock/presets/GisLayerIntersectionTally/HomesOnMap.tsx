import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { HomeBadge } from "./HomeBadge";
import { HomeDots } from "./HomeDots";
import { HomeLine } from "./HomeLine";
import { LAYER_CUES } from "./layerCues.constants";
import { useHomePlaces } from "./useHomePlaces";
import type { Home } from "./getHomesFromInput";
import type { Input } from "./GisLayerIntersectionTally.schema";
import type { ReactNode } from "react";

type Props = {
  homes: readonly Home[];
  layers: Input["layers"];
  frame: number;
  accent: string;
};

/**
 * Every home on its exact point, with its number beside it. Homes on one
 * point have a number each.
 */
export function HomesOnMap({
  homes,
  layers,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const { points, badges, leaders } = useHomePlaces({
    households: [...homes],
    layers,
  });
  return (
    <g>
      {leaders.map((leader) => {
        const key = `${leader.from.x} ${leader.from.y}`;
        return <HomeLine key={key} {...leader} color={quiet} />;
      })}
      {homes.map(({ id, isChosen }, index) => {
        const isRinged = isChosen && frame >= LAYER_CUES.chosen;
        return (
          <g
            key={id}
            data-household-marker={id}
            data-selected-household={isRinged ? id : undefined}
          >
            <HomeBadge
              {...{ id, index, accent, isRinged }}
              {...badges[index]}
              place="map"
            />
          </g>
        );
      })}
      <HomeDots {...{ homes, points }} fill={quiet} />
    </g>
  );
}
