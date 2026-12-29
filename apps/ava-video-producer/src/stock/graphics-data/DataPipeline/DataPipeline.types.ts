import type { ResolvedVideoComponents } from "../../../videoTheme/videoTheme.types";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { DataPipelineInput } from "../../presets/DataPipeline/DataPipeline.schema";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { PipelineState } from "./getPipelineStateFromFrame";
import type { PipelineLayout } from "./usePipelineLayout";

/** Rendering data shared within DataPipeline. */
export type Props = GraphicProps & { input: DataPipelineInput };
/** Rendering data shared within DataPipeline. */
export type Drawing = Props & {
  style: ResolvedVideoComponents["DataPipeline"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  shapes: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  layout: PipelineLayout;
  state: PipelineState;
  /** Opacity of the heading, the rail and the words under it. */
  frameOpacity: number;
};
