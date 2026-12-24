import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import {
  STAGE_HEIGHT,
  STAGE_TOP,
  STAGE_WIDTH,
} from "./PipelineStage.constants";
import type { StagePanelData } from "./PipelineStage.types";
import type { ReactNode } from "react";

type Props = StagePanelData;

/**
 * The accent outline of a stage that works or has committed, and the tint of
 * one that has committed, inside `StagePanel`.
 */
export function StageTint({
  stage,
  shapes,
  panel,
  accent,
  state,
  style,
}: Readonly<
  Pick<Props, "stage" | "shapes" | "panel" | "accent" | "state" | "style">
>): ReactNode {
  if (state.phase === "pending") {
    return null;
  }
  const tint =
    state.phase === "complete" ? shapes.wash(style.activeTintAlpha) : 0;
  return (
    <SteadyRect
      x={stage.x}
      y={STAGE_TOP}
      width={STAGE_WIDTH}
      height={STAGE_HEIGHT}
      rx={shapes.corner(panel.radius)}
      fill={accent}
      fillOpacity={tint}
      stroke={accent}
      strokeOpacity={style.activeStrokeAlpha}
      strokeWidth={shapes.stroke(style.activeStrokeWidth)}
    />
  );
}
