import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { DistanceValue } from "./DistanceValue";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../PdfNearestLabelReview.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  distance: number;
  index: number;
  y: number;
  container: TextFitContainer;
};

/** Fits the ordinal, label and optional distance inside the rail card. */
export function CandidateRailLabels(props: Readonly<Props>): ReactNode {
  const { input, index, frame, distance, y, container } = props;
  const label = input.labels[index];
  return (
    <>
      <LabelSlots
        fits={[
          {
            slotId: `labels.${index}.ordinal`,
            fieldPath: ["labels", index, "id"],
            container,
          },
          {
            slotId: `labels.${index}.text`,
            fieldPath: ["labels", index, "text"],
            container,
          },
        ]}
        labels={[
          [String(index + 1), 550, y + 24, 22, 14, 1],
          [label.text, 582, y + 24, 306, 16, 2],
        ]}
      />
      {input.showDistanceValues ? (
        <DistanceValue
          labelId={label.id}
          index={index}
          container={container}
          distance={distance}
          y={y}
          frame={frame}
        />
      ) : undefined}
    </>
  );
}
