import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { RowReference } from "./RowReference";
import type { Props as SourceProps } from "./CoordinateRowSourceShared.types";
import type { ReactNode } from "react";

type Props = SourceProps & { y: number };

/** Paints the row identifier and optional literal coordinate pair. */
export function CoordinateRowLabels({
  row,
  y,
  showValues,
}: Readonly<Props>): ReactNode {
  const { index } = row;
  return (
    <>
      {row.reason === "plotted" ? <RowReference row={row} y={y} /> : undefined}
      <LabelSlots
        fits={[
          { slotId: `rows.${index}.id`, fieldPath: ["rows", index, "id"] },
        ]}
        labels={[[row.id, 510, y + 4, 410, 12, 1]]}
      />
      {showValues ? (
        <g data-coordinate-value={row.id}>
          <LabelSlots
            fits={[
              {
                slotId: `rows.${index}.latitude`,
                fieldPath: ["rows", index, "latitude"],
              },
              {
                slotId: `rows.${index}.longitude`,
                fieldPath: ["rows", index, "longitude"],
              },
            ]}
            labels={[
              [JSON.stringify(row.latitude), 480, y + 22, 210, 12, 3],
              [JSON.stringify(row.longitude), 710, y + 22, 210, 12, 3],
            ]}
          />
        </g>
      ) : undefined}
    </>
  );
}
