import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useCardLineInk } from "../../../primitives/RoomyLabel/useCardLineInk";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getCenteredBaseline,
  KEY_RADIUS,
  type Point,
} from "../reviewLayout.constants";
import type { ReactNode } from "react";

type Props = {
  /** The place of the name among the names. */
  index: number;
  /** Whether it stands on the page or on the card of its name. */
  on: "page" | "card";
  center: Point;
};

const WIDTH = 2 * KEY_RADIUS;

/** The number that stands for a name, on the page and on its card. */
export function KeyBadge({ index, on, center }: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const card = on === "page" ? "surface" : "elevated";
  const ink = useCardLineInk(card);
  const text = String(index + 1);
  const { fontSize } = useRoomyType({
    step: "xs",
    rooms: [{ text, width: WIDTH, maxLines: 1, y: 5, bottom: 7 }],
  });
  const y = getCenteredBaseline({ center: center.y, fontSize });
  return (
    <g data-key-badge={`${on}:${index}`}>
      <SteadyShape
        shape={{ kind: "circle", cx: center.x, cy: center.y, r: KEY_RADIUS }}
        // A hand-drawn ring this small would run into its number.
        profile={{ ...sketch.shape, roughness: 0 }}
        fill={color[card]}
        stroke={ink}
        strokeWidth={strokeWidth}
      />
      <LabelInRoom
        {...{ text, y, fontSize }}
        color={ink}
        x={center.x}
        anchor="middle"
        width={WIDTH}
        maxLines={1}
        bottom={center.y + KEY_RADIUS}
        fit={{
          slotId: `labels.${index}.key.${on}`,
          fieldPath: ["labels", index, "id"],
        }}
      />
    </g>
  );
}
