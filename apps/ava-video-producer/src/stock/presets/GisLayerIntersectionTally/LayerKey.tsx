import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { LayerSwatch } from "./LayerSwatch";
import type { Input } from "./GisLayerIntersectionTally.schema";
import type { ReactNode } from "react";

type Props = { layers: Input["layers"] };

/** The two layers by name, each after a piece of its own line. */
export function LayerKey({ layers }: Readonly<Props>): ReactNode {
  const rooms = layers.map(({ label }, index) => {
    const y = 95 + index * 25;
    return { text: label, width: 840, maxLines: 1, y, bottom: y + 8 };
  });
  const type = useRoomyType({ step: "xs", rooms });
  return (
    <g>
      {layers.map(({ id }, index) => {
        return (
          <g key={id}>
            <LayerSwatch index={index} y={rooms[index].y - 5} />
            <RoomyLabel
              {...rooms[index]}
              x={80}
              type={type}
              fit={{
                slotId: `layers.${index}.label`,
                fieldPath: ["layers", index, "label"],
              }}
            />
          </g>
        );
      })}
    </g>
  );
}
