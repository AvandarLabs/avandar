import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useAreaStyles } from "./useAreaStyles";
import type { Input } from "./CatchmentUnionGaps.schema";
import type { ReactNode } from "react";

type Props = { catchments: Input["catchments"]; accent: string };

/** From one area of the key to the next. */
const PITCH = 230;

/** The areas by name, each under a piece of its own line. */
export function AreaKey({ catchments, accent }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const styles = useAreaStyles(accent);
  const strokeWidth = useCappedStroke("emphasis");
  const rooms = catchments.map(({ label }) => {
    return { text: label, width: 210, maxLines: 3, y: 98, bottom: 136 };
  });
  const type = useRoomyType({ step: "3xs", rooms });
  return (
    <g>
      {catchments.map(({ id }, index) => {
        const x = 40 + index * PITCH;
        return (
          <g key={id}>
            <SteadyShape
              shape={{ kind: "line", x1: x, y1: 78, x2: x + 36, y2: 78 }}
              profile={sketch.shape}
              {...styles[index]}
              strokeWidth={strokeWidth}
            />
            <RoomyLabel
              {...rooms[index]}
              x={x}
              type={type}
              fit={{
                slotId: `catchments.${index}.label`,
                fieldPath: ["catchments", index, "label"],
              }}
            />
          </g>
        );
      })}
    </g>
  );
}
