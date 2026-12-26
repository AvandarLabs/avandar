import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPipelineStateFromFrame } from "./getPipelineStateFromFrame";
import { PipelineEndpoints } from "./PipelineEndpoints";
import { PipelineHeading } from "./PipelineHeading";
import { PipelineProgress } from "./PipelineProgress";
import { PipelineStages } from "./PipelineStages";
import { usePipelineEntrance } from "./usePipelineEntrance";
import { usePipelineLayout } from "./usePipelineLayout";
import type { Props } from "./DataPipeline.types";
import type { ReactNode } from "react";

/** Renders the authored pipeline study for StockGraphic at a given frame. */
export function DataPipeline(props: Readonly<Props>): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "DataPipeline",
    props: {},
  });
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const numStages = props.input.stages.length;
  const layout = usePipelineLayout(numStages);
  const { opacity: frameOpacity } = usePipelineEntrance({ frame: props.frame });
  const state = getPipelineStateFromFrame({
    frame: props.frame,
    numStages,
    resolveFrames: motion.press.duration,
  });
  const drawing = {
    ...props,
    style,
    tokens,
    shapes,
    layout,
    state,
    frameOpacity,
  };
  return (
    <g>
      <PipelineHeading {...drawing} />
      <PipelineStages {...drawing} />
      <PipelineProgress {...drawing} />
      <PipelineEndpoints {...drawing} />
    </g>
  );
}
