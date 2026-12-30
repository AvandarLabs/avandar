import { DATA_PIPELINE_DEFAULT_INPUT } from "../../../presets/DataPipeline/DataPipeline.fixtures";
import { readStock, THEME_ROWS, type StockDrawing } from "./stockDrawing";
import type { DataPipelineInput } from "../../../presets/DataPipeline/DataPipeline.schema";

const STAGES = DATA_PIPELINE_DEFAULT_INPUT.stages;

/** The default with fewer stages, or with other values. */
export function makeInput(
  count: number,
  changes: Partial<DataPipelineInput> = {},
): DataPipelineInput {
  return {
    ...DATA_PIPELINE_DEFAULT_INPUT,
    stages: STAGES.slice(0, count),
    ...changes,
  };
}

/** Draws and reads one frame of the preset. */
export function readPipeline(
  frame: number,
  input = DATA_PIPELINE_DEFAULT_INPUT,
  extreme = THEME_ROWS[0],
): StockDrawing {
  return readStock({
    request: { preset: "data-pipeline", input },
    frame,
    extreme,
  });
}

/** What one frame says about every stage, the meter and the handoff. */
export function summarize(drawing: Readonly<StockDrawing>): {
  phases: string;
  numChecks: number;
  meter: string | undefined;
  markers: string[];
} {
  return {
    phases: drawing
      .all("[data-pipeline-stage]")
      .map((stage) => {
        return (stage.getAttribute("data-stage-phase") ?? "?").charAt(0);
      })
      .join(""),
    numChecks: drawing.all("[data-stage-check]").length,
    meter:
      drawing
        .all("[data-pipeline-meter]")[0]
        ?.getAttribute("data-pipeline-meter") ?? undefined,
    markers: drawing.all("[data-pipeline-marker]").map((marker) => {
      return marker.getAttribute("data-pipeline-marker") ?? "?";
    }),
  };
}
