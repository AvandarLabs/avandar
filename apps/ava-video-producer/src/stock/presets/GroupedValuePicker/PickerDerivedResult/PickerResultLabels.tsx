import { PickerResultLabel } from "./PickerResultLabel";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { PickerResultLabelData } from "./PickerResultLabel";
import type { ReactNode } from "react";

type Props = {
  offset: number;
  container: TextFitContainer;
  labels: readonly PickerResultLabelData[];
};

/** Paints result-card labels in local coordinates after checking the pose. */
export function PickerResultLabels({
  offset,
  container,
  labels,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {labels.map((label) => {
        return (
          <PickerResultLabel
            key={label.slotId}
            {...{ offset, container, label }}
          />
        );
      })}
    </g>
  );
}
