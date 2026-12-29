import { Arrival } from "../../../graphics-common/Arrive/Arrival";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { usePipelineEntrance } from "../usePipelineEntrance";
import { ICON_OFFSET_X } from "./PipelineStage.constants";
import { StagePanel } from "./StagePanel";
import type { Props } from "./PipelineStage.types";
import type { ReactNode } from "react";

/** One numbered stage card of `DataPipeline`, from its entrance on. */
export function PipelineStage(props: Readonly<Props>): ReactNode {
  const { stage, index, frame, state } = props;
  const style = GraphicThemeHooks.useGraphicProps({
    name: "DataPipeline",
    props: {},
  });
  const panel = GraphicThemeHooks.useGraphicProps({
    name: "Panel",
    props: {},
  });
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { start, progress } = usePipelineEntrance({ frame, index });
  return (
    <g data-pipeline-stage={index} data-stage-phase={state.phase}>
      <Arrival {...{ motion, frame, start, progress }}>
        <StagePanel
          {...{ ...props, style, panel, shapes }}
          iconX={stage.x + ICON_OFFSET_X}
        />
      </Arrival>
    </g>
  );
}
