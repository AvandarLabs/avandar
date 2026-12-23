import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CONVERSATION_LAYOUT } from "../PrivateCaseConversation.constants";
import { useConversationLine } from "../useConversationLine";
import { ClosingDoor } from "./ClosingDoor";
import { UnfoldingScreen } from "./UnfoldingScreen";
import { useWallEnds } from "./useWallEnds";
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
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const line = useConversationLine("wall");
  const { upper, lower } = useWallEnds();
  const { rooms, doorway } = CONVERSATION_LAYOUT;
  const { y, height } = rooms.meeting;
  return (
    <g data-partition={partition} data-closed={closure === 1}>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${doorway.x} ${y} V${upper} M${doorway.x} ${lower} V${y + height}`,
        }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.inactive}
        strokeWidth={line}
      />
      {partition === "screen" ? (
        <UnfoldingScreen closure={closure} />
      ) : (
        <ClosingDoor closure={closure} />
      )}
    </g>
  );
}
