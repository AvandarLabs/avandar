import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  STAGE_HEIGHT,
  STAGE_TOP,
  STAGE_WIDTH,
} from "./PipelineStage.constants";
import { StageActiveRing } from "./StageActiveRing";
import { StageCard } from "./StageCard";
import { StageIcon } from "./StageIcon";
import { StageLabel } from "./StageLabel";
import { StageOrdinal } from "./StageOrdinal";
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
    options.state.phase !== "pending" && options.style.activeStrokeAlpha > 0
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
    <StageCard
      box={{
        x: options.stage.x,
        y: STAGE_TOP,
        width: STAGE_WIDTH,
        height: STAGE_HEIGHT,
      }}
    >
      <StageTint {...options} />
      <StageOrdinal {...options} panelFit={panelFit} />
      <StageIcon
        x={options.iconX}
        accent={options.accent}
        isComplete={options.state.phase === "complete"}
      />
      <StageActiveRing
        x={options.iconX}
        frame={options.frame}
        accent={options.accent}
        state={options.state}
        titleSize={options.textSizes.cardTitle}
      />
      <StageLabel
        x={options.iconX}
        label={options.stage.label}
        detail={options.stage.detail}
        index={options.index}
        frame={options.frame}
        textSizes={options.textSizes}
        {...panelFit}
      />
    </StageCard>
  );
}
