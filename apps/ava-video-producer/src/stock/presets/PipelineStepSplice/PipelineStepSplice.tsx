import { prop } from "@avandar/utils";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EditCaption } from "./EditCaption";
import { getSpliceGeometryFromInputAndFrame } from "./getSpliceGeometryFromInputAndFrame";
import { getSpliceScheduleFromMotion } from "./getSpliceScheduleFromMotion";
import { PipelineStrip } from "./PipelineStrip/PipelineStrip";
import { SplicePreview } from "./SplicePreview/SplicePreview";
import { SpliceTitle } from "./SpliceTitle";
import { useSpliceOpacity } from "./useSpliceOpacity";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PipelineStepSplice.schema";
import type { ReactNode } from "react";

/** Complete splice props. The shared renderer owns the loop envelope. */
export type Props = GraphicProps & { input: Input };

/** Fit a single authored operation into the requested middle gap. */
export function PipelineStepSplice({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const isMeasuring = useTextFitCollector() !== undefined;
  const getOpacity = useSpliceOpacity(frame);
  const schedule = getSpliceScheduleFromMotion({
    motion,
    numOriginals: input.steps.length - 1,
  });
  const { raising, retiring, panel } = schedule;
  const steps = getSpliceGeometryFromInputAndFrame({ input, frame, motion });
  const captionOpacity =
    getOpacity(raising) *
    (1 - getSteadyProgress({ frame, ...retiring, easing: motion.exit.easing }));
  return (
    <g>
      <SpliceTitle text={input.title} />
      {captionOpacity > 0 || isMeasuring ? (
        <EditCaption
          text={input.editLabel}
          step={steps.find(prop("isInserted"))!}
          opacity={captionOpacity}
        />
      ) : undefined}
      <PipelineStrip
        steps={steps}
        schedule={schedule}
        joinStyle={input.joinStyle}
        frame={frame}
        accent={accent}
      />
      {input.showPreview && (frame >= panel.from || isMeasuring) ? (
        <SplicePreview
          preview={input.preview}
          schedule={schedule}
          frame={frame}
          accent={accent}
        />
      ) : undefined}
    </g>
  );
}
