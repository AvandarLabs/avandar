import type { ResolvedVideoComponents } from "../../../../videoTheme/videoTheme.types";
import type { DataPipelineInput } from "../../../presets/DataPipeline/DataPipeline.schema";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { StageState } from "../getPipelineStateFromFrame";
import type { StageTextSizes } from "./useStageTextSizes";

/** Rendering data shared within PipelineStage. */
export type Stage = DataPipelineInput["stages"][number] & {
  x: number;
};
/** Rendering data shared within PipelineStage. */
export type Props = {
  stage: Stage;
  index: number;
  frame: number;
  accent: string;
  state: StageState;
  /** The type sizes every card shares. */
  textSizes: StageTextSizes;
};
/** Rendering data shared within PipelineStage. */
export type StagePanelData = Props & {
  style: ResolvedVideoComponents["DataPipeline"];
  panel: ResolvedVideoComponents["Panel"];
  shapes: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  iconX: number;
};
