import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { ONE_LINE, PLOT, TOKEN_RADIUS } from "../gridPlaces.constants";
import type { LabelRoom } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

/** Points on the edge reach this far over it, with their outlines. */
const CLEAR = TOKEN_RADIUS + 2;
const { x, y, size } = PLOT;
/** From the lower edge to the baseline of the words under the plot. */
const BELOW = { baseline: 23, bottom: 26 };
/** From a baseline to the middle of its letters, and to the end of its room. */
const BESIDE = { middle: 4, bottom: 3 };

type AxisLabel = LabelRoom & {
  id: string;
  x: number;
  anchor: "middle" | "end";
};

function _getLabelBelow({
  id,
  text,
  share,
}: Readonly<{ id: string; text: string; share: number }>): AxisLabel {
  return {
    ...{ id: `x${id}`, text, maxLines: ONE_LINE, width: 60, anchor: "middle" },
    x: x + share * size,
    y: y + size + BELOW.baseline,
    bottom: y + size + BELOW.bottom,
  };
}

function _getLabelBeside({
  id,
  text,
  share,
}: Readonly<{ id: string; text: string; share: number }>): AxisLabel {
  const baseline = y + share * size + BESIDE.middle;
  return {
    ...{ id: `y${id}`, text, maxLines: ONE_LINE, anchor: "end" },
    x: x - CLEAR,
    width: x - CLEAR - 4,
    y: baseline,
    bottom: baseline + BESIDE.bottom,
  };
}

/** Every word of the two axes. Both run from 0 to 100. */
const AXIS_LABELS = [
  _getLabelBelow({ id: ".from", text: "0", share: 0 }),
  _getLabelBelow({ id: "", text: "X", share: 0.5 }),
  _getLabelBelow({ id: ".to", text: "100", share: 1 }),
  _getLabelBeside({ id: ".from", text: "0", share: 0 }),
  _getLabelBeside({ id: "", text: "Y", share: 0.5 }),
  _getLabelBeside({ id: ".to", text: "100", share: 1 }),
];

/** The names and the ends of both axes, clear of points on the edge. */
export function PlotAxes(): ReactNode {
  const type = useRoomyType({ step: "3xs", rooms: AXIS_LABELS });
  return AXIS_LABELS.map(({ id, ...label }) => {
    return (
      <RoomyLabel
        key={id}
        {...{ ...label, type }}
        fit={{ slotId: `axes.${id}`, fieldPath: ["points"] }}
      />
    );
  });
}
