import { Panel } from "../../../graphics-common/Panel";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { StageText } from "../StageText";
import {
  STAGE_HEIGHT,
  STAGE_TOP,
  STAGE_WIDTH,
} from "./PipelineStage.constants";
import { StageIcon } from "./StageIcon";
import { StageLabel } from "./StageLabel";
import { StageTint } from "./StageTint";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { StagePanelData } from "./PipelineStage.types";
import type { ReactNode } from "react";

type Props = StagePanelData;

function useStagePanelFit(
  options: Readonly<Props>,
): Pick<TextFitHint, "container" | "unsupportedGeometry"> {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const activeStroke =
    options.active * options.style.activeStrokeAlpha > 0
      ? options.style.activeStrokeWidth
      : 0;
  const container = {
    left: options.stage.x,
    top: STAGE_TOP,
    width: STAGE_WIDTH,
    height: STAGE_HEIGHT,
    radius: options.shapes.corner(options.panel.radius),
    stroke:
      options.shapes.stroke(Math.max(options.panel.strokeWidth, activeStroke)) /
      2,
  };
  const unsupportedGeometry = sketch.box.roughness
    ? ("rough-pill" as const)
    : undefined;
  return { container, unsupportedGeometry };
}

/** Renders the stage panel layer for PipelineStage. */
export function StagePanel(options: Readonly<Props>): ReactNode {
  const panelFit = useStagePanelFit(options);
  return (
    <Panel
      x={options.stage.x}
      y={STAGE_TOP}
      width={STAGE_WIDTH}
      height={STAGE_HEIGHT}
    >
      <StageTint {...options} />
      <StageText
        role="pill"
        frame={options.frame}
        index={options.index}
        x={options.stage.x + 22}
        y={239}
        fit={{
          slotId: `stages.${options.index}.ordinal`,
          fieldPath: ["stages", options.index],
          ...panelFit,
        }}
      >
        {`0${options.index + 1}`}
      </StageText>
      <StageIcon
        x={options.iconX}
        accent={options.accent}
        active={options.active}
      />
      <StageLabel
        x={options.iconX}
        label={options.stage.label}
        detail={options.stage.detail}
        index={options.index}
        frame={options.frame}
        {...panelFit}
      />
    </Panel>
  );
}
