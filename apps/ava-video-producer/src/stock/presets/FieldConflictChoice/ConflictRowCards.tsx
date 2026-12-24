import { ConflictCandidate } from "./ConflictCandidate";
import {
  CARD,
  getChosenPlaceFromLane,
  getConflictCandidateStateFromField,
  type ConflictLane,
} from "./getConflictCandidateStateFromField";
import { PassingClip } from "./PassingClip";
import type { ReactNode } from "react";

type Props = {
  /** Starts the names of the row's clips. */
  id: string;
  lane: ConflictLane;
  fieldIndex: number;
  accent: string;
};

/**
 * Both cards of one row, the chosen one last. While it passes in front, the
 * other one only shows where it is not covered.
 */
export function ConflictRowCards({
  id,
  lane,
  fieldIndex,
  accent,
}: Readonly<Props>): ReactNode {
  const { field, input } = lane;
  const front = getChosenPlaceFromLane(lane);
  const cards = input.sources.map((source, sourceIndex) => {
    const { x } = getConflictCandidateStateFromField({
      ...lane,
      source,
      sourceIndex,
    });
    const isFront = source.id === field.chosenSourceId;
    const isPassed =
      front !== undefined && !isFront && Math.abs(x - front.x) < CARD.width;
    return { source, sourceIndex, x, isFront, isPassed };
  });
  const isFrontFirst = cards[0].isFront;
  return (isFrontFirst ? [cards[1], cards[0]] : cards).map(
    ({ source, sourceIndex, x, isPassed }) => {
      const clipId = isPassed ? `${id}-passed-${fieldIndex}` : undefined;
      return (
        <g key={source.id}>
          {clipId && front ? (
            <PassingClip id={clipId} x={x} frontX={front.x} top={front.top} />
          ) : undefined}
          <ConflictCandidate
            source={source}
            sourceIndex={sourceIndex}
            lane={lane}
            fieldIndex={fieldIndex}
            accent={accent}
            clipId={clipId}
          />
        </g>
      );
    },
  );
}
