import { SteadyShape } from "../../../stock/primitives/SteadyShape/SteadyShape";
import { getPacketsInFlight } from "./packetFlightHelpers";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { ResolvedVideoSemantic } from "../../../videoTheme/videoTheme.types";
import type { GraphEdge } from "../../scenes.types";
import type { RingedEdge } from "./ringedGraph.types";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  edges: readonly GraphEdge[];
  geometries: ReadonlyMap<string, RingedEdge>;
  colors: ResolvedVideoSemantic["color"]["scene"];
  sketch: ResolvedVideoSemantic["sketch"]["shape"];
  motion: VideoMotion;
};

/**
 * The packets on their way through a graph, over all of its lines. Each is a
 * dot in the brand color with a rim that stands out from the ground, and a
 * tail that tells which way it is going.
 */
export function RingedPackets({
  edges,
  geometries,
  colors,
  sketch,
  ...clock
}: Readonly<Props>): ReactNode {
  return edges.flatMap((edge) => {
    const geometry = geometries.get(edge.id)!;
    const { radius, rimWidth, tailLength } = geometry.packet;
    return getPacketsInFlight({ ...clock, edge, geometry }).map(
      ({ key, middle, heading, traveled }) => {
        // The tail grows out of the card behind it.
        const tail = Math.min(tailLength, traveled + radius);
        const halfWidth = radius - rimWidth;
        return (
          <g
            key={key}
            data-graph-packet={key}
            transform={`translate(${middle.x} ${middle.y}) rotate(${heading})`}
          >
            <path
              d={`M ${-tail} 0 L 0 ${-halfWidth} L 0 ${halfWidth} Z`}
              fill={colors.foreground}
            />
            <g data-graph-packet-body={key}>
              <SteadyShape
                shape={{
                  kind: "circle",
                  cx: 0,
                  cy: 0,
                  r: radius - rimWidth / 2,
                }}
                profile={sketch}
                fill={colors.brand}
                stroke={colors.foreground}
                strokeWidth={rimWidth}
              />
            </g>
          </g>
        );
      },
    );
  });
}
