import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { OutcomeTally } from "../OutcomeTally";
import { CoordinateGraticule } from "./CoordinateGraticule";
import type { ReactNode } from "react";

type Props = {
  /** The authored word for rows that end on the map. */
  label: string;
  numOutcomeRows: number;
  numRows: number;
};

const HEAD_Y = 132;
const TALLY_X = 370;

/** The map with its own word and tally over it. */
export function TriageMap({
  label,
  numOutcomeRows,
  numRows,
}: Readonly<Props>): ReactNode {
  const words = {
    text: label,
    width: 290,
    maxLines: 3,
    y: HEAD_Y,
    bottom: HEAD_Y + 41,
  };
  const type = useRoomyType({ step: "xs", rooms: [words] });
  return (
    <g>
      <CoordinateGraticule />
      <RoomyLabel
        {...words}
        x={40}
        type={type}
        fit={{ slotId: "labels.plotted", fieldPath: ["labels", "plotted"] }}
      />
      <OutcomeTally
        outcome="plotted"
        {...{ numOutcomeRows, numRows }}
        at={{ x: TALLY_X, y: HEAD_Y }}
      />
    </g>
  );
}
