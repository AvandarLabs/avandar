import { getRoomyTypeFromRooms } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { usePanelContainer } from "./usePanelContainer";
import type { ReactNode } from "react";

type Props = { sum: number };

const LEFT = 360;
/** One line, with nothing under its figures but the category. */
const ROOM = { y: 263, bottom: 272, width: 190, maxLines: 1 };
/** How much larger than the largest label the sum is, and the most it is. */
const SCALE = 1.4;
const MOST_SIZE = 28;
/** The size that the longest sum has room for. */
const LEAST_SIZE = 12;

/** The sum of the marked rows, as large as its digits have room for. */
export function LocalQuerySum({ sum }: Readonly<Props>): ReactNode {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const container = usePanelContainer("local");
  const largestLabel = GraphicThemeHooks.useGraphicFontSize("2xl");
  const room = { ...ROOM, text: String(sum) };
  const { fontSize } = getRoomyTypeFromRooms({
    role: data,
    themeSize: Math.min(MOST_SIZE, largestLabel * SCALE),
    usualSize: LEAST_SIZE,
    rooms: [{ ...room, bottom: Infinity }],
  });
  return (
    <g data-local-result={sum}>
      <RoomyLabel
        {...room}
        x={LEFT}
        type={{ fontSize, drop: 0 }}
        card="surface"
        fit={{ slotId: "result.value", fieldPath: ["rows"], container }}
      />
    </g>
  );
}
