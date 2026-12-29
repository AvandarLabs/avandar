import { Motion } from "../../../../motion";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { PRINT } from "../classroomRoom.constants";
import { useBoardPrint } from "./useBoardPrint";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  /** Whether the board changes to large print at all. */
  hasLargePrint: boolean;
  /** How far the words have grown, from 0 to 1. */
  progress: number;
  container: TextFitContainer;
};

/**
 * The words on the board. With large print they are set in the large size from
 * the beginning and seen smaller until they grow, so that no word moves to
 * another line on the way.
 */
export function ClassroomBoardText({
  text,
  hasLargePrint,
  progress,
  container,
}: Readonly<Props>): ReactNode {
  const { usual, large, growth } = useBoardPrint(text);
  const { x, top, width, bottom } = PRINT;
  const scale = hasLargePrint
    ? Motion.mix({ t: progress, from: 1 / growth, to: 1 })
    : 1;
  return (
    <g
      transform={`translate(${x * (1 - scale)} ${top * (1 - scale)}) scale(${scale})`}
    >
      <LabelInRoom
        {...{ text, x, width, bottom }}
        {...(hasLargePrint ? large : usual)}
        color={useCardInk("surface")}
        fit={{
          slotId: "activity.boardText",
          fieldPath: ["activity", "boardText"],
          container,
        }}
      />
    </g>
  );
}
