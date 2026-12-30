import { ClosingDoor } from "./ClosingDoor";
import { DoorwayWall } from "./DoorwayWall";
import { UnfoldingScreen } from "./UnfoldingScreen";
import type { ReactNode } from "react";

type Props = {
  partition: "door" | "screen";
  /** From 0 with the doorway open to 1 with it closed. */
  closure: number;
};

/** The wall between the rooms, with what closes the doorway in it. */
export function ConversationPartition({
  partition,
  closure,
}: Readonly<Props>): ReactNode {
  return (
    <g data-partition={partition} data-closed={closure === 1}>
      <DoorwayWall />
      {partition === "screen" ? (
        <UnfoldingScreen closure={closure} />
      ) : (
        <ClosingDoor closure={closure} />
      )}
    </g>
  );
}
