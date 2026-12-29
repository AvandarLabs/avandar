import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SpliceModuleShared } from "./SpliceModuleShared/SpliceModuleShared";
import { type Props as SpliceModuleSharedProps } from "./SpliceModuleShared/SpliceModuleShared.types";
import type { ReactNode } from "react";

type Props = Pick<SpliceModuleSharedProps, "step" | "accent">;

/** The step's card, outlined in the accent if it is the inserted step. */
export function StepBody({ step, accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <SteadyRect
      data-step-body={step.id}
      x={SpliceModuleShared.STEP_BOX.left}
      y={SpliceModuleShared.STEP_BOX.top}
      width={SpliceModuleShared.STEP_BOX.width}
      height={SpliceModuleShared.STEP_BOX.height}
      rx={scales.corner(SpliceModuleShared.STEP_CORNER)}
      fill={tokens.color.surface}
      stroke={step.isInserted ? accent : tokens.color.line}
      strokeWidth={scales.stroke(
        step.isInserted ? tokens.stroke.default : tokens.stroke.hairline,
      )}
    />
  );
}
