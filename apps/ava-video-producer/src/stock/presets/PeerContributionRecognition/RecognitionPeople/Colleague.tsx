import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { RECOGNITION_CUES } from "../getRecognitionSchedule";
import { PERSON_SIZE, SHOULDERS } from "../recognitionLayout.constants";
import { useColleaguePose } from "../useColleaguePose";
import { PersonName } from "./PersonName";
import { PointingArm } from "./PointingArm";
import type { Input } from "../PeerContributionRecognition.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; color: string };

const EYE_RADIUS = 2.5;

/**
 * Whoever gives thanks: body, reaching arm, eye and name fade in as one, so no
 * part of them is ever seen alone.
 */
export function Colleague({ input, frame, color }: Readonly<Props>): ReactNode {
  const { hand, eye } = useColleaguePose({ frame, input });
  return (
    <CueFadeIn frame={frame} {...RECOGNITION_CUES.people}>
      <g data-person-part="body" data-person-of="colleague">
        <PersonGlyph
          {...SHOULDERS.colleague}
          size={PERSON_SIZE}
          color={color}
          omittedArms="left"
        />
      </g>
      <PointingArm hand={hand} color={color} />
      <g data-person-part="eye" data-person-of="colleague">
        <circle cx={eye.x} cy={eye.y} r={EYE_RADIUS} fill={color} />
      </g>
      <PersonName people={input.people} who="colleague" />
    </CueFadeIn>
  );
}
