import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CustodyCheckpoint } from "../CustodyCheckpoint";
import { CustodyShape } from "../CustodyShape";
import { useCustodyLine } from "../useCustodyLine";
import { ContainerName } from "./ContainerName";
import { LaneTrack } from "./LaneTrack";
import { MovingContainer } from "./MovingContainer";
import type { Props } from "./CustodyLaneShared.types";
import type { ReactNode } from "react";

/** The largest corner that stays clear of a name on three lines. */
const LARGEST_CORNER = 12;

/**
 * One container's row: a band that holds its name, the rail it rides on and
 * the facts recorded at every stop it has reached.
 */
export function CustodyLane(props: Readonly<Props>): ReactNode {
  const { crate, index, place, stops, state, emphasis, accent, input } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const line = useCustodyLine("band");
  const corner = Math.min(scales.corner(tokens.corner.cell), LARGEST_CORNER);
  return (
    <g data-container={crate.id} opacity={state.opacity}>
      <g data-row-band={crate.id}>
        <CustodyShape
          shape={{ kind: "rect", ...place.band }}
          corner={corner}
          fill={tokens.color.surface}
          stroke={tokens.color.line}
          strokeWidth={line}
        />
      </g>
      <LaneTrack y={place.railY} stops={stops} />
      <ContainerName text={crate.label} index={index} room={place.label} />
      {crate.checkpoints.map((checkpoint, stop) => {
        const opacity = state.facts[stop];
        return opacity === undefined ? undefined : (
          <CustodyCheckpoint
            key={checkpoint.stopId}
            x={stops[stop].x}
            y={place.factsY}
            {...{ checkpoint, opacity, emphasis, accent }}
            showMonitoring={input.showMonitoring}
          />
        );
      })}
      <MovingContainer
        {...{ crate, index, place, accent }}
        x={state.containerX}
        showIdentity={input.showIdentityRibbon}
      />
    </g>
  );
}
