import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import {
  getRoomyLabelLayout,
  getRoomyTypeFromRooms,
} from "../../primitives/RoomyLabel/roomyLabelHelpers";
import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SUBSCRIPTION_PILL } from "./subscriptionLayoutHelpers";
import { SubscriptionLiteral } from "./SubscriptionLiteral";
import { useSubscriptionStroke } from "./useSubscriptionStroke";
import type { ReactNode } from "react";

/** From the sides of the filter to its category, and the usual type size. */
const INSET = 16;
const USUAL_SIZE = 12;
/** The height of capitals, as a share of the type size. */
const CAPITALS = 0.72;

/** The one filter. It stays where it is while it acts on the views. */
export function SubscriptionPill({
  category,
  accent,
}: Readonly<{ category: string; accent: string }>): ReactNode {
  const { color, corner, text } = GraphicThemeHooks.useGraphicTokens();
  const themeSize = GraphicThemeHooks.useGraphicFontSize("md");
  const radius = GraphicThemeHooks.useGraphicShapeScales().corner(corner.cell);
  const strokeWidth = useSubscriptionStroke("default");
  const ink = useCardInk("elevated");
  const { left, top, width, height } = SUBSCRIPTION_PILL;
  const role = text.graphic.data;
  const room = { text: category, width: width - 2 * INSET, maxLines: 1 };
  const { fontSize } = getRoomyTypeFromRooms({
    role,
    themeSize,
    usualSize: USUAL_SIZE,
    rooms: [{ ...room, y: 20, bottom: height }],
  });
  const layout = getRoomyLabelLayout({ ...room, role, fontSize });
  const painted = layout ? getPaintedWidthFromLayout(layout) : room.width;
  const free = Math.max(0, room.width - painted);
  const box = { left, top, width, height, radius, stroke: strokeWidth / 2 };
  return (
    <g data-filter="true" data-x={left}>
      <SteadyRect
        {...{ x: left, y: top, width, height, strokeWidth }}
        rx={radius}
        fill={color.elevated}
        stroke={accent}
      />
      <SubscriptionLiteral
        value={category}
        x={left + INSET + free / 2}
        y={top + (height + CAPITALS * fontSize) / 2}
        width={room.width}
        fontSize={fontSize}
        color={ink}
        slotId="selectedCategory"
        fieldPath={["selectedCategory"]}
        container={box}
      />
    </g>
  );
}
