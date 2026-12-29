import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import type { Input } from "./SharedExperimentPredictions.schema";
import type { ExperimentType } from "./useExperimentType";
import type { ReactNode } from "react";

type Props = { input: Input; type: ExperimentType };

const LEFT = 40;
const TITLE = { x: LEFT, y: 35, width: 880, bottom: 48, maxLines: 1 };
const HEADING = { x: LEFT, y: 72, width: 880, bottom: 98, maxLines: 2 };
const CAPTION = { x: LEFT, y: 588, width: 880, bottom: 598, maxLines: 1 };

/** The title, the heading over the learners, and the note at the bottom. */
export function ExperimentLabels({
  input: { caption, labels },
  type: { title, heading, value },
}: Readonly<Props>): ReactNode {
  return (
    <>
      <LabelInRoom
        {...TITLE}
        y={TITLE.y + title.drop}
        text={labels.experiment}
        fontSize={title.fontSize}
        fit={{
          slotId: "labels.experiment",
          fieldPath: ["labels", "experiment"],
        }}
      />
      <LabelInRoom
        {...HEADING}
        y={HEADING.y + heading.drop}
        text={labels.prediction}
        fontSize={heading.fontSize}
        fit={{
          slotId: "labels.prediction",
          fieldPath: ["labels", "prediction"],
        }}
      />
      <LabelInRoom
        {...CAPTION}
        y={CAPTION.y + value.drop}
        text={caption}
        fontSize={value.fontSize}
        fit={{ slotId: "caption", fieldPath: ["caption"] }}
      />
    </>
  );
}
