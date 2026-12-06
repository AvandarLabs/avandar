import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  container: TextFitContainer;
  index: number;
  participant: string;
};

/** Fits request text inside its moving strip and labels its legend entry. */
export function BookingRequestLabels({
  container,
  index,
  participant,
}: Readonly<Props>): ReactNode {
  return (
    <LabelSlots
      fits={[
        {
          slotId: `requests.${index}.stripNumber`,
          fieldPath: ["requests", index],
          container,
        },
        {
          slotId: `requests.${index}.legendNumber`,
          fieldPath: ["requests", index],
        },
        {
          slotId: `requests.${index}.participant`,
          fieldPath: ["requests", index, "participant"],
        },
      ]}
      labels={[
        [String(index + 1), container.left + 10, container.top + 26, 40, 16, 1],
        [`${index + 1}`, 48, 130 + index * 58, 30, 14, 1],
        [participant, 85, 130 + index * 58, 245, 14, 3],
      ]}
    />
  );
}
