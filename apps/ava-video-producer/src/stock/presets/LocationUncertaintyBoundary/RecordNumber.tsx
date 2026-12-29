import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { index: number; y: number; isFocused: boolean; accent: string };

/** The number of a record, on the end of its line from the map. */
export function RecordNumber({
  index,
  y,
  isFocused,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const room = {
    text: String(index + 1),
    width: 16,
    maxLines: 1,
    y: y + 17,
    bottom: y + 21,
  };
  const type = useRoomyType({ step: "3xs", rooms: [room] });
  return (
    <g data-record-number={index + 1}>
      <SteadyRect
        x={440}
        y={y + 1}
        width={24}
        height={24}
        rx={scales.corner(corner.pill)}
        fill="none"
        stroke={isFocused ? accent : color.inactive}
      />
      <RoomyLabel
        {...room}
        x={448.5}
        type={type}
        fit={{
          slotId: `locations.${index}.index`,
          fieldPath: ["locations", index],
        }}
      />
    </g>
  );
}
