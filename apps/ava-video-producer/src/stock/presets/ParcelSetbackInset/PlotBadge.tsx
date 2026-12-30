import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { useCopyFill } from "../../primitives/RoomyLabel/useCopyFill";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { useSpacingShift } from "../../primitives/RoomyLabel/useSpacingShift";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BADGE } from "./setbackPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  id: string;
  /** The place of the plot in the input. */
  index: number;
  x: number;
  y: number;
  accent: string;
  place: "map" | "table";
};

/** The heaviest circle that leaves the number and the plot beside it free. */
const HEAVIEST = 2;

/** The number of a plot, the same on the map and in the table. */
export function PlotBadge({
  id,
  index,
  x,
  y,
  accent,
  place,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const on = place === "map" ? "surface" : "ground";
  const quiet = useQuietLineColor({ accent, on });
  const strokeWidth = Math.min(useCappedStroke("hairline"), HEAVIEST);
  const room = {
    text: String(index + 1),
    width: 2 * BADGE.radius,
    maxLines: 1,
    y: y + 4,
    bottom: y + 5.5,
  };
  const { fontSize, drop } = useRoomyType({ step: "3xs", rooms: [room] });
  const shift = useSpacingShift({ room, fontSize });
  return (
    <g data-badge={`${place}-${id}`}>
      <SteadyShape
        shape={{ kind: "circle", cx: x, cy: y, r: BADGE.radius }}
        profile={sketch.shape}
        fill={useCopyFill()}
        stroke={quiet}
        strokeWidth={strokeWidth}
      />
      <LabelInRoom
        {...room}
        fontSize={fontSize}
        x={x + shift}
        y={room.y + drop}
        anchor="middle"
        color={useCardInk("copy")}
        fit={{
          slotId: `parcels.${index}.${place}-number`,
          fieldPath: ["parcels", index],
        }}
      />
    </g>
  );
}
