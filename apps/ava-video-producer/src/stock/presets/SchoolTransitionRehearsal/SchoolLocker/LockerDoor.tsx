import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  FLOOR_Y,
  getDoorWidth,
  getHandle,
  LOCKER,
} from "../rehearsalLayout.constants";
import type { ReactNode } from "react";

type Props = { stopId: string; angle: number; accent: string };

/** The air slots, from the top of the door, and the share they are wide. */
const SLOTS = [18, 28, 38];
const SLOT_SHARE = { from: 0.28, to: 0.72 };

/** The locker's door with its handle, turned on its left edge. */
export function LockerDoor({
  stopId,
  angle,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const width = getDoorWidth(angle);
  const handle = getHandle(angle);
  const slots = SLOTS.map((slot) => {
    const [from, to] = [SLOT_SHARE.from, SLOT_SHARE.to].map((share) => {
      return LOCKER.x + share * width;
    });
    return `M${from} ${LOCKER.top + slot} H${to}`;
  }).join(" ");
  return (
    <g data-door-angle={angle}>
      <SteadyRect
        data-locker-door={stopId}
        x={LOCKER.x}
        y={LOCKER.top}
        width={width}
        height={FLOOR_Y - LOCKER.top}
        fill={color.surface}
        stroke={accent}
        strokeWidth={strokeWidth}
      />
      <SteadyShape
        shape={{ kind: "path", d: slots }}
        profile={sketch.shape}
        stroke={accent}
      />
      <circle
        data-locker-handle=""
        cx={handle.x}
        cy={handle.y}
        r={5}
        fill={accent}
      />
    </g>
  );
}
