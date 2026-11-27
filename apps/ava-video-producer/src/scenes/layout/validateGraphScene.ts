import { SceneGeometry } from "./SceneGeometry";
import type { GraphEdge, GraphNode, TraversalBeat } from "../scenes.types";

function _getValidatedGraphNodeIds(nodes: readonly GraphNode[]): Set<string> {
  if (!nodes.length || nodes.length > 12) {
    throw new Error("GraphScene needs 1 to 12 nodes");
  }
  const ids = new Set<string>();
  nodes.forEach((node) => {
    if (!node.id || ids.has(node.id)) {
      throw new Error(`Duplicate or empty graph node id: ${node.id}`);
    }
    if (!node.label.trim()) {
      throw new Error(`Graph node ${node.id} needs a label`);
    }
    ids.add(node.id);
    SceneGeometry.assertUnit({ value: node.x, name: `${node.id}.x` });
    SceneGeometry.assertUnit({ value: node.y, name: `${node.id}.y` });
  });
  return ids;
}

/** Validates graph node bounds, edge references, and traversal ordering. */
export function validateGraphScene({
  nodes,
  edges,
  traversal = [],
}: Readonly<{
  nodes: readonly GraphNode[];
  edges: readonly GraphEdge[];
  traversal?: readonly TraversalBeat[];
}>): void {
  const ids = _getValidatedGraphNodeIds(nodes);
  const edgeIds = new Set<string>();
  edges.forEach((edge) => {
    if (!edge.id || edgeIds.has(edge.id)) {
      throw new Error(`Duplicate or empty edge id: ${edge.id}`);
    }
    if (!ids.has(edge.from) || !ids.has(edge.to) || edge.from === edge.to) {
      throw new Error(`Invalid graph edge: ${edge.id}`);
    }
    edgeIds.add(edge.id);
  });
  traversal.forEach((beat, index) => {
    SceneGeometry.assertFrame({
      value: beat.atFrame,
      name: "traversal.atFrame",
    });
    if (!ids.has(beat.nodeId)) {
      throw new Error(`Unknown traversal node: ${beat.nodeId}`);
    }
    if (index && beat.atFrame <= traversal[index - 1].atFrame) {
      throw new Error("Traversal frames must be strictly increasing");
    }
  });
}
