import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { ROSTER } from "./clusterPlaces.constants";
import { GrowingLabel } from "./GrowingLabel";
import { RosterKey } from "./RosterKey";
import { useRosterRows } from "./useRosterRows";
import type { Input } from "./ClusterEpicurveLink.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "cases">;

/**
 * From the top of a row: the first baseline of a long name, the baseline of
 * one on a single line, and the room below the last one.
 */
const NAME = { y: 9, restY: 16, below: 1, maxLines: 3 };

/** The number and the name of every case. It stays as it is throughout. */
export function CaseRoster({ cases }: Readonly<Props>): ReactNode {
  const rows = useRosterRows(cases);
  const names = cases.map(({ label }, index) => {
    const top = rows.y + index * rows.height;
    return {
      text: label,
      width: ROSTER.nameWidth,
      maxLines: NAME.maxLines,
      y: top + NAME.y,
      bottom: top + rows.height - NAME.below,
    };
  });
  const type = useRoomyType({ step: "3xs", rooms: names });
  return (
    <g>
      {cases.map(({ id }, index) => {
        const top = rows.y + index * rows.height;
        return (
          <g key={id}>
            <RosterKey index={index} y={top} />
            <GrowingLabel
              {...{ ...names[index], type }}
              x={ROSTER.nameX}
              restY={top + NAME.restY}
              grows="both"
              fit={{
                slotId: `cases.${index}.label`,
                fieldPath: ["cases", index, "label"],
              }}
            />
          </g>
        );
      })}
    </g>
  );
}
