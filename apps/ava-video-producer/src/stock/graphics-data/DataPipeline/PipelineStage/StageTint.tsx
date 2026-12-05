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
export function StageTint(options: Readonly<Props>): ReactNode {
  return (
    <StockRect
      x={options.stage.x}
      y={STAGE_TOP}
      width={STAGE_WIDTH}
      height={STAGE_HEIGHT}
      rx={options.shapes.corner(options.panel.radius)}
      fill={options.accent}
      fillOpacity={
        options.active * options.shapes.wash(options.style.activeTintAlpha)
      }
      stroke={options.accent}
      strokeOpacity={options.active * options.style.activeStrokeAlpha}
      strokeWidth={options.shapes.stroke(options.style.activeStrokeWidth)}
    />
  );
}
