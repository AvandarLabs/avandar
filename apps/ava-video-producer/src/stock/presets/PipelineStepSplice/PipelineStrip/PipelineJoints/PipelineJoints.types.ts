import type { SpliceStep } from "../../getSpliceGeometryFromInputAndFrame";
import type { SpliceSchedule } from "../../getSpliceScheduleFromMotion";
import type { Input } from "../../PipelineStepSplice.schema";

/** What the joints of one frame are drawn from. */
export type PipelineJointsProps = {
  steps: readonly SpliceStep[];
  schedule: SpliceSchedule;
  joinStyle: Input["joinStyle"];
  frame: number;
  accent: string;
  /** How visible each card is. A joint is as visible as its fainter card. */
  opacities: readonly number[];
};
