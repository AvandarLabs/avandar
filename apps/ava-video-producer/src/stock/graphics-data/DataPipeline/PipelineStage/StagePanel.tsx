import { getFitFromSlot } from "../../../textFit/getFitFromSlot";
import { Panel } from "../../../graphics-common/Panel";
import { Text } from "../../../graphics-common/Text";
import { getDataPipelineStageLayout } from "../../../presets/DataPipeline/getDataPipelineStageLayout";
import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  STAGE_HEIGHT,
  STAGE_TOP,
  STAGE_WIDTH,
} from "./PipelineStage.constants";
import { StageIcon } from "./StageIcon";
import { StageLabel } from "./StageLabel";
import type { StagePanelData } from "./PipelineStage.types";
import type { ReactNode } from "react";

type Props = StagePanelData;

/** Renders the stage panel layer for PipelineStage. */
export function StagePanel(options: Readonly<Props>): ReactNode {
  const text = getDataPipelineStageLayout({
    stage: options.stage,
    index: options.index,
    theme: GraphicThemeHooks.useGraphicTheme(),
  });
  return (
    <Panel
      x={options.stage.x}
      y={STAGE_TOP}
      width={STAGE_WIDTH}
      height={STAGE_HEIGHT}
    >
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
      <Text
        role="pill"
        x={text.ordinal.x}
        y={text.ordinal.y}
        fit={getFitFromSlot(text.ordinal)}
      >
        0{options.index + 1}
      </Text>
      <StageIcon
        x={options.iconX}
        accent={options.accent}
        active={options.active}
      />
      <StageLabel label={text.label} detail={text.detail} />
    </Panel>
  );
}
