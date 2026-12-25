import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LockCard } from "./LockCard";
import { LOCK_GRID, LOCK_TRAY } from "./lockLayout.constants";
import { LOCK_ROOMS } from "./useLockLabelTypes";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./OrderedLockAcquisition.schema";
import type { ReactNode } from "react";

type Props = {
  resource: Input["resources"][number];
  index: number;
  type: RoomyType;
};

/** A shared resource, with the place its one key lies on. */
export function LockTray({
  resource,
  index,
  type,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const { top, width, height } = LOCK_TRAY;
  const slotId = `resources.${index}`;
  return (
    <g data-lock-tray={resource.id}>
      <LockCard
        resource={resource}
        card="elevated"
        stroke={color.line}
        box={{
          x: LOCK_GRID.left + index * LOCK_GRID.column,
          y: top,
          width,
          height,
        }}
        room={LOCK_ROOMS.tray}
        type={type}
        inset={10}
        idY={73}
        labelSource={{
          slotId: `${slotId}.label`,
          fieldPath: ["resources", index, "label"],
        }}
        idSource={{
          slotId: `${slotId}.id`,
          fieldPath: ["resources", index, "id"],
        }}
      />
    </g>
  );
}
