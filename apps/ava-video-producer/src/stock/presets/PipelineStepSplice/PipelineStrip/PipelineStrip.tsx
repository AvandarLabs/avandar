import { prop } from "@avandar/utils";
import { CHAIN_Y } from "../getSpliceGeometryFromInputAndFrame";
import { SpliceModule } from "../SpliceModule/SpliceModule";
import { useSpliceOpacity } from "../useSpliceOpacity";
import { LandingOutline } from "./LandingOutline";
import { PipelineJoints } from "./PipelineJoints";
import type { SpliceStep } from "../getSpliceGeometryFromInputAndFrame";
import type { SpliceSchedule } from "../getSpliceScheduleFromMotion";
import type { Input } from "../PipelineStepSplice.schema";
import type { ReactNode } from "react";

type Props = {
  steps: readonly SpliceStep[];
  schedule: SpliceSchedule;
  joinStyle: Input["joinStyle"];
  frame: number;
  accent: string;
};

/** How visible each card is, in the final order. */
function useCardOpacities({
  steps,
  schedule,
  frame,
}: Readonly<Pick<Props, "steps" | "schedule" | "frame">>): number[] {
  const getOpacity = useSpliceOpacity(frame);
  const insertedIndex = steps.findIndex(prop("isInserted"));
  const { chain, chainStagger, raising } = schedule;
  return steps.map((_, index) => {
    if (index === insertedIndex) {
      return getOpacity(raising);
    }
    const place = index < insertedIndex ? index : index - 1;
    const wait = place * chainStagger;
    return getOpacity({ from: chain.from + wait, to: chain.to + wait });
  });
}

/**
 * The chain of cards and its joints. One joint opens for the new card, which
 * comes down into the outlined gap.
 */
export function PipelineStrip(props: Readonly<Props>): ReactNode {
  const { steps, schedule, frame, accent } = props;
  const opacities = useCardOpacities({ steps, schedule, frame });
  const getOpacity = useSpliceOpacity(frame);
  const { outline, landing } = schedule;
  return (
    <g>
      <PipelineJoints {...props} opacities={opacities} />
      {frame >= outline.from && frame < landing.to ? (
        <LandingOutline
          x={steps.find(prop("isInserted"))!.x}
          y={CHAIN_Y}
          opacity={getOpacity(outline)}
        />
      ) : undefined}
      {steps.map((step, index) => {
        return opacities[index] === 0 ? undefined : (
          <SpliceModule
            key={step.id}
            step={step}
            index={index}
            opacity={opacities[index]}
            accent={accent}
          />
        );
      })}
    </g>
  );
}
