import { prop } from "@avandar/utils";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ClusterEpicurveLink.schema";
import type { getCasePositionsFromInput } from "../getCasePositionsFromInput";

type ClusterObstacleOptions = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  positions: ReturnType<typeof getCasePositionsFromInput>;
};

const DEFAULT_STROKE_HALF = 0.5;

/**
 * Returns every static non-text obstacle box in `cluster-epicurve-link`,
 * including map panel, investigation bracket, histogram bars, bin lines, and
 * case key boxes.
 */
export function getClusterObstacles({
  input,
  theme,
  positions,
}: Readonly<ClusterObstacleOptions>): StockObstacleBox[] {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const bracketHalf = scales.stroke(theme.semantic.stroke.default) / 2;
  const mapPanel: StockObstacleBox = {
    xMin: 45,
    xMax: 325,
    yMin: 130,
    yMax: 350,
  };
  const selected = positions.filter(prop("isInvestigated"));
  const bracketBox: StockObstacleBox = {
    xMin: Math.min(...selected.map(prop("mapX"))) - 10 - bracketHalf,
    xMax: Math.max(...selected.map(prop("mapX"))) + 10 + bracketHalf,
    yMin: Math.min(...selected.map(prop("mapY"))) - 12 - bracketHalf,
    yMax: Math.max(...selected.map(prop("mapY"))) + 12 + bracketHalf,
  };
  const binLines: StockObstacleBox[] = Array.from(
    { length: input.timeBins.length + 1 },
    (_unused, index) => {
      return {
        xMin: 348 + index * 38,
        xMax: 382 + index * 38,
        yMin: 343 - DEFAULT_STROKE_HALF,
        yMax: 343 + DEFAULT_STROKE_HALF,
      };
    },
  );
  const histogramBars: StockObstacleBox[] = positions.map((position) => {
    return {
      xMin: position.histogramX - 15,
      xMax: position.histogramX + 15,
      yMin: position.histogramY - 13,
      yMax: position.histogramY + 2,
    };
  });
  const keyBoxes: StockObstacleBox[] = positions.map((position) => {
    const pad = position.isFocused
      ? 1 + DEFAULT_STROKE_HALF
      : DEFAULT_STROKE_HALF;
    return {
      xMin: 627 - pad,
      xMax: 650 + pad,
      yMin: 143 + position.index * 26 - pad,
      yMax: 166 + position.index * 26 + pad,
    };
  });
  return [mapPanel, bracketBox, ...binLines, ...histogramBars, ...keyBoxes];
}
