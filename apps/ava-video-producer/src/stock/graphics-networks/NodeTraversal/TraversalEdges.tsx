import { TraversalRouteSummary } from "../../presets/NodeTraversal/TraversalRouteSummary/TraversalRouteSummary";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getKeyedEdgesFromNodes } from "./getKeyedEdgesFromNodes";
import { TraversalEdge } from "./TraversalEdge";
import type { TraversalEdgesData } from "./NodeTraversal.types";
import type { ReactNode } from "react";

type Props = TraversalEdgesData;

/** The neutral directed graph and the summary its walk grows into. */
export function TraversalEdges(options: Readonly<Props>): ReactNode {
  const edge = GraphicThemeHooks.useGraphicProps({ name: "Edge", props: {} });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { summary } = options;
  return (
    <>
      {summary ? (
        <g data-route-summary={summary.label} opacity={summary.opacity}>
          <TraversalRouteSummary
            label={summary.label}
            reserveLabel={summary.reserveLabel}
            accent={options.accent}
          />
        </g>
      ) : null}
      {getKeyedEdgesFromNodes({
        edges: options.edges,
        nodes: options.nodes,
      }).map((keyed) => {
        return (
          <TraversalEdge
            key={keyed.key}
            options={options}
            edge={edge}
            scales={scales}
            keyed={keyed}
          />
        );
      })}
    </>
  );
}
