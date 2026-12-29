import { GraphEdgeView } from "../../GraphEdgeView/GraphEdgeView";
import { RingedPackets } from "../../ringed/RingedPackets";
import css from "./EdgeLayer.module.css";
import type { GraphLayerProps } from "../GraphCanvas.types";
import type { ReactNode } from "react";

/** The lines of a graph with their labels and packets, under its cards. */
export function EdgeLayer({
  size,
  ...content
}: Readonly<GraphLayerProps>): ReactNode {
  const { edges, markerId, ringed } = content;
  const scene = ringed?.colors.edges ?? content.scene;
  return (
    <svg aria-hidden="true" {...size} className={css.edgeLayer}>
      <defs>
        <marker
          id={markerId}
          markerWidth="8"
          markerHeight="8"
          refX="7"
          refY="4"
          orient="auto"
          markerUnits="strokeWidth"
        >
          <path d="M 0 0 L 8 4 L 0 8 z" fill={scene.mutedForeground} />
        </marker>
      </defs>
      {edges.map((edge) => {
        return (
          <GraphEdgeView key={edge.id} edge={edge} {...content} scene={scene} />
        );
      })}
      {ringed ? (
        <RingedPackets
          {...content}
          geometries={ringed.geometries}
          colors={scene}
          sketch={content.tokens.sketch.shape}
        />
      ) : null}
    </svg>
  );
}
