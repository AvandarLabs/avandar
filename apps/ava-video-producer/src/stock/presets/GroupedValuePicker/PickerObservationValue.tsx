import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./GroupedValuePicker.schema";
import type { ReactNode } from "react";

type Props = {
  observation: Input["observations"][number];
  x: number;
  missingLabel: string;
  index: number;
  container: TextFitContainer;
};

function _getMissingMarkFit({
  index,
  container,
}: Readonly<{ index: number; container: TextFitContainer }>) {
  return {
    slotId: `observations.${index}.missingMark`,
    fieldPath: ["observations", index, "value"],
    container,
  };
}

function _getValueFit({ observation, index, container }: Readonly<Props>) {
  return {
    slotId: `observations.${index}.value`,
    fieldPath:
      observation.value === null
        ? ["labels", "missing"]
        : ["observations", index, "value"],
    container,
  };
}

/** Missing marks and formatted source values share the original tile slots. */
export function PickerObservationValue(props: Readonly<Props>): ReactNode {
  const { observation, x, missingLabel, index, container } = props;
  return (
    <>
      {observation.value === null ? (
        <LabelSlots
          labels={[["∅", x + 120, 180, 16, 12, 1]]}
          fits={[_getMissingMarkFit({ index, container })]}
        />
      ) : null}
      <LabelSlots
        fits={[_getValueFit(props)]}
        labels={[
          [
            observation.value === null
              ? missingLabel
              : String(observation.value),
            x + 8,
            224,
            128,
            12,
            5,
          ],
        ]}
      />
    </>
  );
}
