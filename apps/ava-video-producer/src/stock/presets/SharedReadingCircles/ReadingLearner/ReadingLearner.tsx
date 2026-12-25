import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { READER_SIZE } from "../getCarrierPose/getCarrierPose";
import { getCarrierSide } from "../readingPlaces.constants";
import { SceneText } from "../SceneText";
import { ReadingHand } from "./ReadingHand";
import type { Input } from "../SharedReadingCircles.schema";
import type { ReaderState } from "../useReadingState";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  bookId: string;
  reader: ReaderState;
  shelf: Input["startingShelf"];
};

/** Beside a reader, on the side away from the arm that holds a book. */
const NUMBER = { x: 21, y: 6 };

/** One reader with their number. The first of a group fetches its book. */
export function ReadingLearner({
  accent,
  bookId,
  reader: {
    id,
    index,
    pose: { hand, posture, x, y },
  },
  shelf,
}: Readonly<Props>): ReactNode {
  const side = getCarrierSide(shelf);
  return (
    <g
      data-reader-id={id}
      data-reader-book={bookId}
      transform={`translate(${x} ${y})`}
    >
      <g data-reader-figure={id}>
        <PersonGlyph
          {...{ posture, x: 0, y: 0, size: READER_SIZE, color: accent }}
          omittedArms={hand ? (side > 0 ? "left" : "right") : undefined}
        />
      </g>
      {hand ? <ReadingHand {...{ accent, hand, learnerId: id }} /> : undefined}
      <SceneText
        text={String(index + 1)}
        fieldPath={["learners", index]}
        slotId={`learners.${index}.readerNumber`}
        canvasOffset={{ x, y }}
        anchor={side > 0 ? "start" : "end"}
        slot={[side * NUMBER.x, NUMBER.y, 20, 12, 1]}
      />
    </g>
  );
}
