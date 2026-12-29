import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { getStepCue } from "../../primitives/CueFadeIn/getStepCue/getStepCue";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CHECK_CUES } from "./expectationCues.constants";
import { getCaseState } from "./getCaseState";
import { OverlayZone } from "./OverlayZone/OverlayZone";
import { StationLabel } from "./StationLabel";
import { STATIONS } from "./stationLayout.constants";
import { StationPair } from "./StationPair/StationPair";
import { StationResult } from "./StationResult";
import type { RoomyType } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import type { Input } from "./ExpectationOverlayCheck.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  index: number;
  accent: string;
  type: RoomyType;
};

/** Frames from one case to the next, and those the last one keeps. */
const CASE_STEP = 8;
const LEAST_FADE = 8;

/** One case: what it is, both values, the outlines, and what came of it. */
export function ExpectationStation({
  frame,
  input,
  index,
  accent,
  type,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const item = input.tests[index];
  const state = getCaseState(item);
  const y = STATIONS.y + index * STATIONS.step;
  const { show, shown, judge } = CHECK_CUES;
  const cue = getStepCue({
    cue: show,
    end: shown,
    index,
    numSteps: input.tests.length,
    needed: LEAST_FADE,
    stagger: motion.scaleStagger(CASE_STEP),
  });
  const opacity = getCueProgress({
    ...{ frame, cue, last: shown, easing: motion.reveal.easing },
    frames: motion.reveal.duration,
  });
  const label = { item, index, y, type };
  return (
    <g data-case={item.id} data-state={state} opacity={opacity}>
      <StationLabel {...label} field="name" />
      {input.showInputs ? (
        <g data-input={item.id}>
          <StationLabel {...label} field="input" />
        </g>
      ) : null}
      <StationPair {...label} labels={input.labels} accent={accent} />
      <OverlayZone
        {...{ frame, item, state, y, accent }}
        sheetMotion={input.sheetMotion}
      />
      {frame >= judge ? (
        <StationResult {...{ input, index, state, y, accent, type }} />
      ) : null}
    </g>
  );
}
