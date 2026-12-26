import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { RECOGNITION_CUES } from "../getRecognitionSchedule";
import { PERSON_SIZE, SHOULDERS } from "../recognitionLayout.constants";
import { useAnswerPaint } from "../useAnswerPaint";
import { PersonName } from "./PersonName";
import type { Input } from "../PeerContributionRecognition.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "people"> & { frame: number; accent: string };

/** Whoever made the work. Their name takes the accent with the credit. */
export function Maker({ people, frame, accent }: Readonly<Props>): ReactNode {
  const { words } = useAnswerPaint({ frame, accent, answer: "credit" });
  return (
    <CueFadeIn frame={frame} {...RECOGNITION_CUES.people}>
      <g data-person-part="body" data-person-of="maker">
        <PersonGlyph {...SHOULDERS.maker} size={PERSON_SIZE} color={accent} />
      </g>
      <PersonName people={people} who="maker" color={words} />
    </CueFadeIn>
  );
}
