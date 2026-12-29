import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CONVERSATION_LAYOUT } from "../PrivateCaseConversation.constants";
import { useConversationLine } from "../useConversationLine";
import { useWallEnds } from "./useWallEnds";
import type { ReactNode } from "react";

/** How far a jamb laps over the wall, which may end that much early. */
const LAP = 2;

/**
 * The wall between the rooms with the doorway in it. A hand-drawn wall stops
 * a little before the doorway, and a straight jamb takes it to the very edge.
 * So nothing strays into the opening, and a closed door meets the wall.
 */
export function DoorwayWall(): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const line = useConversationLine("wall");
  const { upper, lower } = useWallEnds();
  const { rooms, doorway } = CONVERSATION_LAYOUT;
  const { y, height } = rooms.meeting;
  const jambs = [
    { top: upper - LAP, bottom: doorway.top },
    { top: doorway.bottom, bottom: lower + LAP },
  ];
  return (
    <g>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${doorway.x} ${y} V${upper} M${doorway.x} ${lower} V${y + height}`,
        }}
        profile={sketch.shape}
        stroke={color.inactive}
        strokeWidth={line}
      />
      {upper < doorway.top
        ? jambs.map(({ top, bottom }) => {
            return (
              <rect
                key={top}
                x={doorway.x - line / 2}
                y={top}
                width={line}
                height={bottom - top}
                fill={color.inactive}
              />
            );
          })
        : undefined}
    </g>
  );
}
