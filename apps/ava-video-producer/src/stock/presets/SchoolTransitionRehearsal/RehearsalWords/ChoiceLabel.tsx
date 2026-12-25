import { toRgba } from "@mantine/core";
import { TextContrast } from "../../../../videoTheme/TextContrast/TextContrast";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type {
  LabelRoom,
  RoomyType,
} from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

type Props = {
  room: LabelRoom & { x: number };
  type: RoomyType;
  isResolved: boolean;
  accent: string;
};

/** The contrast from which WCAG 2 calls text readable. */
const READABLE = 4.5;
/** The bar beside the first line of the choice. */
const BAR = { offset: 14, width: 5, rise: 14, height: 19 };

/** The accent for words on the ground, where it can be read there. */
function useAccentInk(accent: string): string | undefined {
  const { ground } = GraphicThemeHooks.useGraphicTokens().color;
  const contrast = TextContrast.getContrastRatioFromColors({
    foreground: accent,
    background: ground,
  });
  return toRgba(accent).a === 1 && contrast >= READABLE ? accent : undefined;
}

/**
 * The learner's choice in the author's words. It takes the accent once the
 * companion has done what it says.
 */
export function ChoiceLabel({
  room,
  type: { fontSize, drop },
  isResolved,
  accent,
}: Readonly<Props>): ReactNode {
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const accentInk = useAccentInk(accent);
  return (
    <g>
      {room.text.trim() ? (
        <rect
          data-choice-mark=""
          x={room.x - BAR.offset}
          y={room.y - BAR.rise}
          width={BAR.width}
          height={BAR.height}
          fill={isResolved ? accent : quiet}
        />
      ) : undefined}
      <LabelInRoom
        {...room}
        y={room.y + drop}
        fontSize={fontSize}
        color={isResolved ? accentInk : undefined}
        fit={{ slotId: "labels.choice", fieldPath: ["labels", "choice"] }}
      />
    </g>
  );
}
