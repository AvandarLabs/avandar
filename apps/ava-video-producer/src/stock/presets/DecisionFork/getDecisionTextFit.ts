import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { DECISION_GEOMETRY } from "./decisionGeometry";
import { getDecisionEntranceRange } from "./getDecisionEntranceRange";
import { getDecisionTextGeometrySupport } from "./getDecisionTextGeometrySupport";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { TextFitHint } from "../../textFit/textFit.types";

/** Where the question must stay, allowing for the heading's entrance rise. */
export function getDecisionPromptFit(theme: ResolvedVideoTheme): TextFitHint {
  const rise = getDecisionEntranceRange(theme);
  return {
    slotId: "prompt",
    fieldPath: ["prompt"],
    bounds: {
      ...STOCK_TEXT_CANVAS,
      y: -rise.minimum,
      height: 600 + rise.minimum,
    },
    unsupportedGeometry: getDecisionTextGeometrySupport(
      theme.semantic.text.graphic.question,
    ),
  };
}

/** The strip above the stem or below the outcome cards for a secondary line. */
export function getDecisionSecondaryFit(
  theme: ResolvedVideoTheme,
  field: "scenarioLabel" | "selectionLabel",
): TextFitHint {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const rise = getDecisionEntranceRange(theme);
  const stemTop =
    DECISION_GEOMETRY.stem.top -
    scales.stroke(theme.components.Edge.strokeWidth) / 2;
  const cardBottom =
    DECISION_GEOMETRY.outcome.top +
    DECISION_GEOMETRY.outcome.height +
    scales.stroke(theme.components.DecisionFork.outcomeStrokeWidth) / 2;
  const isScenario = field === "scenarioLabel";
  return {
    slotId: field,
    fieldPath: [field],
    width: 960,
    classicValidation: { policy: "unbounded", allowParagraphs: true },
    bounds: isScenario
      ? { x: 0, y: 0, width: 960, height: stemTop - rise.maximum }
      : { x: 0, y: cardBottom, width: 960, height: 600 - cardBottom },
    unsupportedGeometry:
      getDecisionTextGeometrySupport(theme.semantic.text.graphic.secondary) ??
      (!isScenario
        ? undefined
        : theme.semantic.motion.entranceStyle === "scale"
          ? "scale-arrive"
          : theme.components.Edge.sketch.roughness
            ? "rough-edge"
            : undefined),
  };
}

/** The inside of a condition or outcome card that its text must not leave. */
export function getDecisionCardFit({
  theme,
  index,
  x,
  isSelected,
  kind,
}: Readonly<{
  theme: ResolvedVideoTheme;
  index: number;
  x: number;
  isSelected: boolean;
  kind: "condition" | "outcome";
}>): TextFitHint {
  const style = theme.components.DecisionFork;
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const shape = DECISION_GEOMETRY[kind];
  const strokeWidth =
    kind === "condition"
      ? isSelected
        ? style.conditionStrokeWidth
        : 0
      : style.outcomeStrokeWidth;
  const stroke = scales.stroke(strokeWidth) / 2;
  const radius = Math.min(
    scales.corner(
      kind === "condition" ? style.conditionRadius : style.outcomeRadius,
    ),
    shape.width / 2,
  );
  return {
    slotId: `branches.${index}.${kind}`,
    fieldPath: ["branches", index, kind],
    bounds: {
      x: x - shape.halfWidth + radius + stroke,
      y: shape.top + stroke,
      width: shape.width - 2 * (radius + stroke),
      height: shape.height - 2 * stroke,
    },
    unsupportedGeometry:
      getDecisionTextGeometrySupport(theme.semantic.text.graphic.choice) ??
      (theme.semantic.sketch.box.roughness ? "rough-box" : undefined),
  };
}
