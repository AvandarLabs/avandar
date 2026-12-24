import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import {
  getRoomyLabelLayout,
  getRoomyTypeFromRooms,
} from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CLASS_BREAK_USUAL_SIZE } from "../classBreakPlaces.constants";
import type { ReactNode } from "react";

/** The room over the scale, from the zones' edge to the current mark's. */
const ROOM = { left: 48, right: 518 };
const LINE = { y: 410, bottom: 423, maxLines: 1 };

/** The border as a number, right over its mark. */
export function RulerNumber({
  x,
  text,
}: Readonly<{ x: number; text: string }>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const width = ROOM.right - ROOM.left;
  const { fontSize, drop } = getRoomyTypeFromRooms({
    role,
    themeSize: GraphicThemeHooks.useGraphicFontSize("xl"),
    usualSize: CLASS_BREAK_USUAL_SIZE.heading,
    rooms: [{ ...LINE, text, width }],
  });
  const layout = getRoomyLabelLayout({ text, width, role, fontSize });
  const painted = layout ? getPaintedWidthFromLayout(layout) : 0;
  const left = Math.min(
    ROOM.right - painted,
    Math.max(ROOM.left, x - painted / 2),
  );
  return (
    <g data-threshold-number={text}>
      <LabelInRoom
        {...{ ...LINE, text, width, fontSize }}
        x={left}
        y={LINE.y + drop}
        fit={{ slotId: "threshold", fieldPath: ["schemes"] }}
      />
    </g>
  );
}
