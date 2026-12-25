import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LockLiteral } from "./LockLiteral";
import { useLockCardOutline, type LockBox } from "./useLockCardOutline";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./OrderedLockAcquisition.schema";
import type { LOCK_ROOMS } from "./useLockLabelTypes";
import type { ReactNode } from "react";

/** A field of the input that a label is taken from. */
export type LabelSource = { slotId: string; fieldPath: Array<string | number> };

type Props = {
  resource: Input["resources"][number];
  /** The theme's color the card has. */
  card: "surface" | "elevated";
  stroke: string;
  box: LockBox;
  room: (typeof LOCK_ROOMS)["tray" | "tile"];
  type: RoomyType;
  /** From the left edge to both labels. */
  inset: number;
  /** From the upper edge to the ID. */
  idY: number;
  labelSource: LabelSource;
  idSource: LabelSource;
  /** Names the card on its outline. */
  "data-request-tile"?: string;
};

/** A resource with its name and its ID, as a tray or as a requested tile. */
export function LockCard({
  resource: { id, label },
  card,
  stroke,
  box,
  room,
  type,
  inset,
  idY,
  labelSource,
  idSource,
  ...marks
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const { radius, strokeWidth, container } = useLockCardOutline(box);
  const ink = useCardInk(card);
  const { x, y } = box;
  return (
    <>
      <SteadyRect
        {...marks}
        {...box}
        rx={radius}
        fill={color[card]}
        {...{ stroke, strokeWidth }}
      />
      <RoomyLabel
        {...room}
        text={label}
        x={x + inset}
        y={y + room.y}
        bottom={y + room.bottom}
        {...{ type, card }}
        fit={{ ...labelSource, container }}
      />
      <LockLiteral
        value={id}
        x={x + inset}
        y={y + idY}
        color={ink}
        fit={{ ...idSource, container }}
      />
    </>
  );
}
