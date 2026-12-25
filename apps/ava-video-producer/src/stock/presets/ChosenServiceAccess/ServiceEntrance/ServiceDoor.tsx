import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ServiceDoorLeaf } from "./ServiceDoorLeaf";
import { useDoorFills } from "./useDoorFills";
import type { ServiceEntranceLayout } from "../getServiceAccessLayout/getServiceAccessLayout";
import type { EntranceInk } from "../useEntranceInks/useEntranceInks";
import type { ReactNode } from "react";

type Props = {
  entrance: ServiceEntranceLayout;
  ink: EntranceInk;
  /** From closed at 0 to folded against the wall at 1. */
  opening: number;
};

/**
 * The room behind a door, its leaf, and its frame. The frame is open on the
 * side the way up comes from, so that a person goes in under it.
 */
export function ServiceDoor({
  entrance,
  ink,
  opening,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const fills = useDoorFills();
  const { id, door } = entrance;
  const { left, right, top, head, threshold } = door;
  return (
    <>
      <rect
        data-entrance-room={id}
        x={left}
        y={top}
        width={right - left}
        height={threshold - top}
        fill={fills.room}
      />
      <ServiceDoorLeaf entrance={entrance} ink={ink} opening={opening} />
      <SteadyShape
        data-door-frame={id}
        shape={{
          kind: "path",
          d: `M${left} ${head} V${top} H${right} V${threshold}`,
        }}
        profile={sketch.shape}
        stroke={ink.color}
        strokeOpacity={ink.opacity}
        strokeWidth={ink.strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  );
}
