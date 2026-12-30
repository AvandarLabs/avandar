import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { useLabelInRoom } from "../../../primitives/LabelInRoom/useLabelInRoom";
import { CONVERSATION_LAYOUT } from "../PrivateCaseConversation.constants";
import { getSupporterLabelOpacity } from "./getSupporterLabelOpacity";
import type { ReactNode } from "react";

type Props = { label: string; index: number; x: number };

/** The first baseline, under the feet of both of the supporter's chairs. */
const LABEL_Y = 474;
/** Clears the room's outline under the name's last line at its widest. */
const FLOOR_GAP = 7;

/**
 * The supporter's name, which goes with them under their chairs. It is
 * measured where it ends up, in the smaller room, so it is set the same way
 * wherever it is. It is out of sight while it would cross the wall.
 */
export function SupporterLabel({
  label,
  index,
  x,
}: Readonly<Props>): ReactNode {
  const { rooms, waitingX } = CONVERSATION_LAYOUT;
  const { y, height } = rooms.waiting;
  const fitted = useLabelInRoom({
    text: label,
    x: waitingX,
    y: LABEL_Y,
    width: 210,
    fontSize: 14,
    maxLines: 3,
    anchor: "middle",
    bottom: y + height - FLOOR_GAP,
    fit: {
      slotId: `people.${index}.label`,
      fieldPath: ["people", index, "label"],
    },
  });
  const width = fitted ? getPaintedWidthFromLayout(fitted) : 0;
  return (
    <g opacity={getSupporterLabelOpacity({ x, width })}>
      <PaintedFitText fitted={fitted} position={{ x }} />
    </g>
  );
}
