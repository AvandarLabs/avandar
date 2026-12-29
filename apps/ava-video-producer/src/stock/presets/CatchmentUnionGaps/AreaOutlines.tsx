import { AreaOutline } from "./AreaOutline";
import { CATCHMENT_CUES } from "./catchmentCues.constants";
import { getAnswerCueFromIndex } from "./getAnswerCueFromIndex";
import { getCatchmentShapesFromInput } from "./getCatchmentShapesFromInput";
import { getWitnessFromHomes } from "./getWitnessFromHomes";
import { useAreaStyles } from "./useAreaStyles";
import type { Input } from "./CatchmentUnionGaps.schema";
import type { Home } from "./getHomesFromInput";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  homes: readonly Home[];
  frame: number;
  accent: string;
  /** How far the common area has taken over. */
  progress: number;
};

const { areas, areasDrawn } = CATCHMENT_CUES;

/**
 * Each area in its own line. An area that answers on a home gets a heavier
 * one. Under the common area they are thin and quiet, or gone if the input
 * wants it.
 */
export function AreaOutlines({
  input,
  homes,
  frame,
  accent,
  progress,
}: Readonly<Props>): ReactNode {
  const styles = useAreaStyles(accent);
  const shapes = getCatchmentShapesFromInput(input);
  const slot = (areasDrawn - areas) / shapes.length;
  const answering = getWitnessFromHomes(homes)?.areaIndexes ?? [];
  const isAnswering = (index: number): boolean => {
    const place = answering.indexOf(index);
    const numAnswers = answering.length;
    return (
      place >= 0 && frame >= getAnswerCueFromIndex({ index: place, numAnswers })
    );
  };
  return (
    <g
      data-original-outlines=""
      opacity={input.showOriginalOutlines ? 1 : 1 - progress}
    >
      {shapes.map(({ id, points }, index) => {
        const cue = Math.floor(areas + index * slot);
        return (
          <AreaOutline
            key={id}
            {...{ id, points, frame, cue, accent, progress }}
            style={styles[index]}
            last={cue + Math.floor(slot)}
            isAnswering={isAnswering(index)}
          />
        );
      })}
    </g>
  );
}
