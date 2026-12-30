import { BOX_ROOMS, MOST_SEATS } from "../gridPlaces.constants";
import { KeyLabel } from "../KeyLabel";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { GridBox } from "../useGridScene/makeGridSceneFromInputAndFrame";
import type { ReactNode } from "react";

type Props = { box: GridBox; ink: string; keySize: FitTextSize };

/**
 * The keys of every point in a full box, each from the frame it lands on. A
 * box whose points all sit side by side needs no list.
 */
export function BoxKeys({
  box: { cell, members, arrived, place },
  ink,
  keySize,
}: Readonly<Props>): ReactNode {
  if (members.length <= MOST_SEATS) {
    return null;
  }
  const { keysLeft, keysRight, numKeyColumns, numKeyRows } = BOX_ROOMS;
  const { keysTop, keysBottom } = BOX_ROOMS;
  const width = (place.width - keysLeft - keysRight) / numKeyColumns;
  const height = (place.height - keysTop - keysBottom) / numKeyRows;
  return (
    <g data-box-keys={cell}>
      {arrived.map(({ id, index }, rank) => {
        const column = rank % numKeyColumns;
        const row = Math.floor(rank / numKeyColumns);
        return (
          <KeyLabel
            key={id}
            index={index}
            x={place.x + keysLeft + (column + 0.5) * width}
            y={place.y + keysTop + (row + 0.5) * height}
            width={width - 4}
            fontSize={keySize}
            color={ink}
            fit={{
              slotId: `points.${index}.key`,
              fieldPath: ["points", index],
            }}
          />
        );
      })}
    </g>
  );
}
