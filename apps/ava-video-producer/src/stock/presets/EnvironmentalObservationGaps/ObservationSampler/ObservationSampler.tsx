import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { OBSERVATION_CUES } from "../observationCues.constants";
import { SamplerArm } from "./SamplerArm";
import { useSamplerPose } from "./useSamplerPose";
import type { ObservationContact } from "../makeObservationLayoutFromInput";
import type { ReactNode } from "react";

type Props = { frame: number; contacts: readonly ObservationContact[] };

const PERSON_SIZE = 16;

/** The person who visits each place and touches it with the tool. */
export function ObservationSampler({
  frame,
  contacts,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const pose = useSamplerPose({ frame, contacts });
  if (!pose) {
    return undefined;
  }
  const { body, scale } = pose;
  const { team: cue, contact: last } = OBSERVATION_CUES;
  return (
    <CueFadeIn
      {...{ frame, cue, last }}
      step="press"
      data-team-position
      data-x={body.x}
      data-y={body.y}
    >
      <PersonGlyph
        {...body}
        size={PERSON_SIZE * scale}
        role="participant"
        color={color.highlight}
        omittedArms="right"
      />
      <SamplerArm pose={pose} />
    </CueFadeIn>
  );
}
