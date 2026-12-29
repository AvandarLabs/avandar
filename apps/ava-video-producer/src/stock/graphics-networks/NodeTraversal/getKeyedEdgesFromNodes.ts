import type { NodeTraversalInput } from "../../presets/NodeTraversal/NodeTraversal.schema";
import type { KeyedTraversalStep } from "./NodeTraversal.types";

/**
 * Authored edges with occurrence keys, by node index rather than label.
 *
 * `TraversalEdges` draws from it, so two nodes that share a label and a
 * repeated directed edge still keep separate, stable identities.
 */
export function getKeyedEdgesFromNodes({
  edges,
  nodes,
}: Readonly<{
  edges: NodeTraversalInput["edges"];
  nodes: NodeTraversalInput["nodes"];
}>): KeyedTraversalStep[] {
  const edgePairCounts = new Map<string, number>();
  return edges.map(([fromIndex, toIndex], stepOffset) => {
    const pairKey = `${fromIndex}->${toIndex}`;
    const occurrence = edgePairCounts.get(pairKey) ?? 0;
    edgePairCounts.set(pairKey, occurrence + 1);
    return {
      key: `${pairKey}#${occurrence}`,
      from: nodes[fromIndex],
      to: nodes[toIndex],
      fromIndex,
      toIndex,
      stepOffset,
    };
  });
}
