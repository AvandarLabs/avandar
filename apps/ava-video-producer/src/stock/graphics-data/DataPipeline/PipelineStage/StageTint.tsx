import { StockRect } from "../../../primitives/StockRect";
import {
  STAGE_HEIGHT,
  STAGE_TOP,
  STAGE_WIDTH,
} from "./PipelineStage.constants";
import type { StagePanelData } from "./PipelineStage.types";
import type { ReactNode } from "react";

type Props = StagePanelData;

/** Paints the active overlay inside StagePanel. */
export function StageTint({
  stage,
  shapes,
  panel,
  accent,
  active,
  style,
}: Readonly<
  Pick<Props, "stage" | "shapes" | "panel" | "accent" | "active" | "style">
>): ReactNode {
  return (
    <StockRect
      x={stage.x}
      y={STAGE_TOP}
      width={STAGE_WIDTH}
      height={STAGE_HEIGHT}
      rx={shapes.corner(panel.radius)}
      fill={accent}
      fillOpacity={active * shapes.wash(style.activeTintAlpha)}
      stroke={accent}
      strokeOpacity={active * style.activeStrokeAlpha}
      strokeWidth={shapes.stroke(style.activeStrokeWidth)}
    />
  );
}
