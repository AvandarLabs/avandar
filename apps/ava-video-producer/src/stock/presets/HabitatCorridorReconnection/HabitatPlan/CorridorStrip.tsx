import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getLaidRoute } from "../getLaidRoute";
import { getStripPath } from "../getStripPath";
import { HABITAT_PLACES } from "../habitatPlaces.constants";
import { DeckPiers } from "./DeckPiers";
import type { RoutePoint } from "../../../primitives/RoutePath/getRoutePointFromProgress";
import type { Input } from "../HabitatCorridorReconnection.schema";
import type { ReactNode } from "react";

type Props = {
  ground: string;
  points: readonly RoutePoint[];
  /** How much of the strip lies there. */
  laid: number;
  /** How far its deck has risen over the road. */
  raised: number;
  stage: Input["decision"]["stage"];
};

const { halfWidth } = HABITAT_PLACES.strip;

/** The strip along its route: an outline as a proposal, filled once built. */
export function CorridorStrip({
  ground,
  points,
  laid,
  raised,
  stage,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { alpha, color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const route = getLaidRoute({ points, progress: laid });
  const isProposal = stage === "proposal";
  const middle = `M ${route
    .map(({ x, y }) => {
      return `${x} ${y}`;
    })
    .join(" L ")}`;
  return (
    <>
      {raised > 0 ? <DeckPiers deckY={points[2].y} /> : undefined}
      <g
        data-corridor-strip={stage}
        data-proposal-interior={isProposal ? "true" : undefined}
      >
        <SteadyShape
          shape={{ kind: "path", d: getStripPath({ route, halfWidth }) }}
          profile={sketch.shape}
          {...{ strokeWidth }}
          fill={isProposal ? ground : color.accentAlt}
          stroke={color.accentAlt}
          strokeLinejoin="round"
        />
      </g>
      <SteadyShape
        data-corridor-route={middle}
        shape={{ kind: "path", d: middle }}
        profile={sketch.shape}
        stroke={isProposal ? color.accentAlt : ground}
        strokeOpacity={alpha.guide}
        strokeWidth={useCappedStroke("hairline")}
        strokeDasharray={atomic.dash.wide.join(" ")}
      />
    </>
  );
}
