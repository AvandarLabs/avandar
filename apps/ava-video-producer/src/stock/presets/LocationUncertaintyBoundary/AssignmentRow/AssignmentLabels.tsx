import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { getAssignmentsFromLocations } from "../getAssignmentsFromLocations";
import type { ReactNode } from "react";

type AssignmentLabelProps = {
  location: ReturnType<typeof getAssignmentsFromLocations>[number];
  index: number;
  container?: TextFitContainer;
};

/** Paints assignment labels at its authored placement. */
export function AssignmentLabels({
  location,
  index,
  container,
}: Readonly<AssignmentLabelProps>): ReactNode {
  return (
    <LabelSlots
      fits={[
        {
          slotId: `locations.${index}.index`,
          fieldPath: ["locations", index],
          container,
        },
        {
          slotId: `locations.${index}.label`,
          fieldPath: ["locations", index, "label"],
          container,
        },
        {
          slotId: `locations.${index}.district`,
          fieldPath: ["locations", index],
          container,
        },
      ]}
      labels={[
        [String(index + 1), 480, 332 + index * 31, 24, 12, 1],
        [location.label, 515, 332 + index * 31, 280, 12, 1],
        [
          location.district < 0 ? "?" : String(location.district + 1),
          815,
          332 + index * 31,
          24,
          12,
          1,
        ],
      ]}
    />
  );
}
