import { GraphLayout } from "../../scenes/layout/GraphLayout";
import { StageSceneGeometryValidation } from "../../storyboard/schema/storyboardSchema/validateStoryboard/StageSceneGeometryValidation";
import {
  runStageGeometryCheck,
  type StageBodyCheckOptions,
} from "./stageSceneCheckHelpers";
import type { FilmTextFitIssue } from "./filmTextFit.types";

function _evaluateGraphNodes(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  const { shot, shotIndex, bounds, theme, item, scopePath } = options;
  if (shot.scene !== "graph" && shot.scene !== "flowchart") {
    return [];
  }
  const isGraph = shot.scene === "graph";
  const nodes = isGraph
    ? shot.props.nodes
    : GraphLayout.flowNodes(shot.props.steps);
  const { cardTitle } = theme.semantic.text.stage;
  return nodes.flatMap((node, nodeIndex) => {
    return runStageGeometryCheck({
      check: () => {
        StageSceneGeometryValidation.checkGraphNode({ node, bounds, theme });
      },
      spec: {
        item,
        scopePath,
        slotId: `${shot.scene}.node.${node.id}`,
        fieldPath: [
          "shots",
          shotIndex,
          "props",
          isGraph ? "nodes" : "steps",
          nodeIndex,
          "label",
        ],
        tokenPath: "text.stage.cardTitle",
        role: cardTitle,
        offendingText: node.label,
      },
    });
  });
}

function _evaluateGraphEdges(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  const { shot, shotIndex, theme, item, scopePath } = options;
  if (shot.scene !== "graph" && shot.scene !== "flowchart") {
    return [];
  }
  const isGraph = shot.scene === "graph";
  const edges = isGraph ? shot.props.edges : shot.props.connectors;
  const { sceneBody } = theme.semantic.text.stage;
  return edges.flatMap((edge, edgeIndex) => {
    const labelText = edge.label;
    if (!labelText) {
      return [];
    }
    return runStageGeometryCheck({
      check: () => {
        StageSceneGeometryValidation.checkGraphEdge({
          label: labelText,
          theme,
        });
      },
      spec: {
        item,
        scopePath,
        slotId: `${shot.scene}.edge.${edgeIndex}`,
        fieldPath: [
          "shots",
          shotIndex,
          "props",
          isGraph ? "edges" : "connectors",
          edgeIndex,
          "label",
        ],
        tokenPath: "text.stage.sceneBody",
        role: sceneBody,
        offendingText: labelText,
      },
    });
  });
}

/**
 * Checks graph and flowchart nodes and labeled edges per element and role,
 * attributing node labels to `cardTitle` and edge labels to `sceneBody`.
 */
export function evaluateGraphFamilyShot(
  options: Readonly<StageBodyCheckOptions>,
): FilmTextFitIssue[] {
  return [..._evaluateGraphNodes(options), ..._evaluateGraphEdges(options)];
}
