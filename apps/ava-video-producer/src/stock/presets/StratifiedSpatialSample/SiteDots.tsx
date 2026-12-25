import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BADGE } from "./samplePlaces.constants";
import { SiteLine } from "./SiteLine";
import type { MapBadgeLeader } from "../../geography/getMapBadgePlaces/getMapBadgePlaces";
import type { ReactNode } from "react";

type Props = { leaders: readonly MapBadgeLeader[]; accent: string };

/**
 * A dot on every place with sites, free of texture, and the line to a number.
 * A number that finds no room in its own part gets no line, since a line
 * never crosses a border.
 */
export function SiteDots({ leaders, accent }: Readonly<Props>): ReactNode {
  const { surface } = GraphicThemeHooks.useGraphicTokens().color;
  const quiet = useQuietLineColor({ accent, on: "surface" });
  const places = leaders.map(({ from, ...line }) => {
    return { ...line, from, key: `${from.x} ${from.y}` };
  });
  return (
    <g>
      {places.map(({ key, from: { x, y } }) => {
        return <circle key={key} cx={x} cy={y} r={BADGE.halo} fill={surface} />;
      })}
      {places.map(({ key, from, to, crossesBorder }) => {
        return crossesBorder ? undefined : (
          <SiteLine key={key} {...{ from, to }} color={quiet} />
        );
      })}
      {places.map(({ key, from: { x, y } }) => {
        return (
          <circle
            key={key}
            data-site-anchor={key}
            cx={x}
            cy={y}
            r={BADGE.dot}
            fill={quiet}
          />
        );
      })}
    </g>
  );
}
