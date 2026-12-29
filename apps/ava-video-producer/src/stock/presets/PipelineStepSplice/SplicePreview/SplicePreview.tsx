import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PreviewValue } from "../PreviewValue";
import { useSpliceOpacity } from "../useSpliceOpacity";
import { PreviewDivider } from "./PreviewDivider";
import { PreviewPanel } from "./PreviewPanel";
import type { SpliceSchedule } from "../getSpliceScheduleFromMotion";
import type { Input } from "../PipelineStepSplice.schema";
import type { ReactNode } from "react";

type Props = {
  preview: Input["preview"];
  schedule: SpliceSchedule;
  frame: number;
  accent: string;
};

/**
 * The supplied example is displayed literally. No operation executes here. The
 * panel opens first, then each value comes in on its own cue.
 */
export function SplicePreview({
  preview,
  schedule,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { easing } = GraphicThemeHooks.useGraphicMotion().entrance;
  const isMeasuring = useTextFitCollector() !== undefined;
  const getOpacity = useSpliceOpacity(frame);
  const { panel, before, after } = schedule;
  return (
    <g data-preview="authored" opacity={getOpacity(panel)}>
      <PreviewPanel
        unfolding={getSteadyProgress({ frame, ...panel, easing })}
      />
      {frame >= before.from || isMeasuring ? (
        <g opacity={getOpacity(before)}>
          <PreviewValue
            label={preview.inputLabel}
            value={preview.inputValue}
            isOutput={false}
            accent={accent}
          />
          <PreviewDivider />
        </g>
      ) : undefined}
      {frame >= after.from || isMeasuring ? (
        <g opacity={getOpacity(after)}>
          <PreviewValue
            label={preview.outputLabel}
            value={preview.outputValue}
            isOutput
            accent={accent}
          />
        </g>
      ) : undefined}
    </g>
  );
}
