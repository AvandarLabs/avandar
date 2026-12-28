import { CohortLabel } from "./CohortLabel";
import { getColumnX } from "./cohortLayoutHelpers";
import type { ReactNode } from "react";

type Props = { label: string; index: number };

/** The last line stands over the fraction, and others go on top of it. */
const LAST_BASELINE = 131;
const ROOM = { y: LAST_BASELINE, bottom: 166, width: 140, maxLines: 3 };

/** The name of a visit over the middle of its column. */
export function VisitHeader({ label, index }: Readonly<Props>): ReactNode {
  return (
    <CohortLabel
      text={label}
      fit={{
        slotId: `visits.${index}.label`,
        fieldPath: ["visits", index, "label"],
      }}
      x={getColumnX(index)}
      {...ROOM}
      anchor="middle"
      hold="last"
    />
  );
}
