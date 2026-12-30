import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useLabelInRoom } from "../../../primitives/LabelInRoom/useLabelInRoom";
import { EXPERIMENT_PLACES } from "../experimentPlaces.constants";
import { StopMark } from "./StopMark";
import type { Input } from "../SharedExperimentPredictions.schema";
import type { ExperimentType } from "../useExperimentType";
import type { ReactNode } from "react";

type Props = { input: Input; observedX: number; type: ExperimentType };

const { ruler } = EXPERIMENT_PLACES;
/** The words stand beside the leader, on the side with room for them. */
const WORDS = { y: ruler.y + 58, beside: 8, width: 332, bottom: 572 };
const LAST_ON_THE_RIGHT = 540;
/** From the words to the distance, in type sizes. */
const STEP = 1.4;

/** Where the ball stopped, with the distance as the author wrote it. */
export function ObservedStop({
  input: { labels, observationDistance, track },
  observedX: x,
  type: { heading, name },
}: Readonly<Props>): ReactNode {
  const isRight = x <= LAST_ON_THE_RIGHT;
  const column = {
    x: isRight ? x + WORDS.beside : x - WORDS.beside,
    width: WORDS.width,
    anchor: isRight ? "start" : "end",
    bottom: WORDS.bottom,
  } as const;
  const words = {
    ...{ ...column, y: WORDS.y + name.drop, fontSize: name.fontSize },
    maxLines: 3,
  };
  const layout = useLabelInRoom({
    ...{ ...words, text: labels.observation },
    fit: { slotId: "labels.observation", fieldPath: ["labels", "observation"] },
  });
  const rise = layout ? getLastBaselineRise(layout) : 0;
  return (
    <>
      <StopMark distance={observationDistance} x={x} />
      <PaintedFitText fitted={layout} />
      <LabelInRoom
        {...column}
        text={`${observationDistance} ${track.unit}`}
        y={words.y + rise + STEP * heading.fontSize}
        fontSize={heading.fontSize}
        maxLines={2}
        fit={{
          slotId: "observationDistance",
          fieldPath: ["observationDistance"],
        }}
      />
    </>
  );
}
