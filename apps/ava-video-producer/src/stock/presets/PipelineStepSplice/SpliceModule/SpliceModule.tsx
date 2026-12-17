import { FitText } from "../../../primitives/FitText/FitText";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SpliceModuleShared } from "./SpliceModuleShared/SpliceModuleShared";
import { type Props } from "./SpliceModuleShared/SpliceModuleShared.types";
import { StepBody } from "./StepBody";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

function _getStepContainer({
  isInserted,
  scales,
  tokens,
}: Readonly<{
  isInserted: boolean;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
}>): TextFitContainer {
  const stroke = isInserted ? tokens.stroke.default : tokens.stroke.hairline;
  return {
    ...SpliceModuleShared.STEP_BOX,
    radius: scales.corner(SpliceModuleShared.STEP_CORNER),
    stroke: scales.stroke(stroke) / 2,
  };
}

function _getStepLabelFit({
  step,
  index,
  scales,
  tokens,
}: Readonly<{
  step: Props["step"];
  index: number;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
}>) {
  return {
    slotId: `steps.${index}.label`,
    fieldPath: ["steps", index, "label"],
    container: _getStepContainer({
      isInserted: step.isInserted,
      scales,
      tokens,
    }),
    unsupportedGeometry: tokens.sketch.box.roughness
      ? ("rough-box" as const)
      : undefined,
  };
}

/**
 * A readable operation stays upright while traveling into its requested gap.
 */
export function SpliceModule({
  step,
  index,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const fit = _getStepLabelFit({ step, index, scales, tokens });
  return (
    <g
      data-step={step.id}
      transform={`translate(${step.x} ${step.y})`}
      opacity={motion.reveal(frame, 12 + index * motion.stagger.list)}
    >
      <StepBody step={step} accent={accent} />
      <SketchedShape
        shape={{ kind: "path", d: "M14 16h32" }}
        profile={tokens.sketch.shape}
        stroke={step.isInserted ? accent : tokens.color.inactive}
        strokeWidth={scales.stroke(tokens.stroke.emphasis)}
      />
      <FitText
        text={step.label}
        fit={fit}
        x={70}
        y={38}
        width={134}
        anchor="middle"
        fontSize={14}
        maxLines={4}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
