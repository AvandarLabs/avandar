import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type {
  LabelRoom,
  RoomyType,
} from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

type Props = {
  index: number;
  name: LabelRoom & { x: number };
  type: RoomyType;
  personX: number;
  accent: string;
};

/** The leader from under the feet to over the name, by way of its corner. */
const LEADER = { top: 486, corner: 493, bottom: 500 };

/**
 * An observer's name under them, on a short leader. The leader has a corner
 * where the name has no room straight below.
 */
export function ObserverName({
  index,
  name,
  type,
  personX,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const strokeWidth = useCappedStroke("hairline");
  const { top, corner, bottom } = LEADER;
  return (
    <g>
      {name.text.trim() ? (
        <g data-observer-leader={index}>
          <SteadyShape
            shape={{
              kind: "path",
              d:
                name.x === personX
                  ? `M${personX} ${top} V${bottom}`
                  : `M${personX} ${top} V${corner} H${name.x} V${bottom}`,
            }}
            profile={sketch.shape}
            stroke={quiet}
            strokeWidth={strokeWidth}
          />
        </g>
      ) : undefined}
      <RoomyLabel
        {...{ ...name, anchor: "middle" }}
        type={type}
        fit={{
          slotId: `observers.${index}.label`,
          fieldPath: ["observers", index, "label"],
        }}
      />
    </g>
  );
}
