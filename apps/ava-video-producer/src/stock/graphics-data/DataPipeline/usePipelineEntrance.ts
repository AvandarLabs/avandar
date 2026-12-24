import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ENTRANCES_END, HEADING_CUE } from "./pipelineSchedule";
import { STAGE_CUE } from "./PipelineStage/PipelineStage.constants";

/** The latest a card may start and still be seen arriving. */
const LATEST_START = ENTRANCES_END - 8;
/** The most cards that arrive one after another. */
const MOST_STEPS = 3;

/** When something enters `DataPipeline`, and how far in it is. */
export type PipelineEntrance = Readonly<{
  start: number;
  progress: number;
  /** Opacity for parts that fade in place, stepped when a theme cuts. */
  opacity: number;
}>;

/**
 * The entrance of one stage card, or of the heading and rail without an
 * index. The theme sets its length and stagger, shortened where they would
 * still run when the first stage starts working. `PipelineStage`, `StageText`,
 * `PipelineConnector` and `DataPipeline` read it.
 */
export function usePipelineEntrance({
  frame,
  index,
}: Readonly<{ frame: number; index?: number }>): PipelineEntrance {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const step = Math.min(
    // A theme without tempo and stagger divides zero by zero.
    motion.stagger.list || 0,
    (LATEST_START - STAGE_CUE) / MOST_STEPS,
  );
  const start = index === undefined ? HEADING_CUE : STAGE_CUE + index * step;
  const progress = getSteadyProgress({
    frame,
    from: start,
    to: Math.min(ENTRANCES_END, start + motion.entrance.duration),
    easing: motion.entrance.easing,
  });
  const isCut = motion.entranceStyle === "none";
  return {
    start,
    progress,
    opacity: isCut ? Number(frame >= start) : progress,
  };
}
