import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SpliceModuleShared } from "./SpliceModuleShared/SpliceModuleShared";
import { type Props } from "./SpliceModuleShared/SpliceModuleShared.types";
import { StepBody } from "./StepBody";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

const LABEL_SIZE = 14;
/** Card left bare under its label. */
const LABEL_PADDING = 4;
/** The most the mark over the label may cover of the card's top. */
const MARK_ROOM = 14;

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
  opacity,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const fit = _getStepLabelFit({ step, index, scales, tokens });
  const markWidth = Math.min(scales.stroke(tokens.stroke.emphasis), MARK_ROOM);
  return (
    <g
      data-step-index={index}
      data-step={step.id}
      transform={`translate(${step.x} ${step.y})`}
      opacity={opacity}
    >
      <StepBody step={step} accent={accent} />
      <SketchedShape
        shape={{ kind: "path", d: "M14 16h32" }}
        profile={tokens.sketch.shape}
        stroke={step.isInserted ? accent : tokens.color.inactive}
        strokeWidth={markWidth}
      />
      <LabelInRoom
        text={step.label}
        fit={fit}
        x={70}
        y={38}
        width={134}
        anchor="middle"
        fontSize={LABEL_SIZE}
        maxLines={4}
        bottom={SpliceModuleShared.STEP_BOX.height - LABEL_PADDING}
      />
    </g>
  );
}
