import { getPickerIdentityLines } from "./GroupedValuePickerTextGeometry";
import { PickerObservationIdentityLine } from "./PickerObservationIdentityLine";
import type { ReactNode } from "react";

type Props = {
  id: string;
  index: number;
  x: number;
};

/** Renders all checked 6-grapheme literal ID lines for one observation. */
export function PickerObservationIdentityLines({
  id,
  index,
  x,
}: Readonly<Props>): ReactNode {
  return getPickerIdentityLines(id).map((line, lineIndex) => {
    return (
      // prettier-ignore
      // Fixed 6-grapheme chunks of one literal observation ID have no
      // independent identity beyond their line position.
      // react-doctor-disable-next-line no-array-index-as-key
      <PickerObservationIdentityLine
        key={lineIndex}
        index={index}
        lineIndex={lineIndex}
        line={line}
        x={x}
      />
    );
  });
}
