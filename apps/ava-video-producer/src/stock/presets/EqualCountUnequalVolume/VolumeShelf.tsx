import { CountedItem } from "./CountedItem";
import { CountGuide } from "./CountGuide";
import { VOLUME_CUES } from "./getPieceSpan";
import { ShelfHeading } from "./ShelfHeading";
import { ShelfTotal } from "./ShelfTotal";
import { useVolumeProgress } from "./useVolumeProgress";
import { getShelfTop } from "./volumePlaceHelpers";
import type { Input } from "./EqualCountUnequalVolume.schema";
import type { CountedItemTypes } from "./useCountedItemTypes";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  groupIndex: number;
  types: CountedItemTypes;
};

/** A collection: how many items it has, how large each is and all of them. */
export function VolumeShelf({ types, ...props }: Readonly<Props>): ReactNode {
  const { input, frame, accent, groupIndex } = props;
  const { id, items } = input.groups[groupIndex];
  const numItems = items.length;
  const { measured, getLaid } = useVolumeProgress({ frame, numItems });
  const shelfY = getShelfTop(groupIndex);
  return (
    <g
      data-group-id={id}
      data-item-count={numItems}
      data-scale-bytes={input.measure.scaleMaximumBytes}
    >
      <ShelfHeading {...{ input, groupIndex, shelfY }} />
      {input.showCountGuides ? (
        <CountGuide groupId={id} {...{ numItems, shelfY, accent }} />
      ) : null}
      {items.map((item, index) => {
        return (
          <CountedItem
            key={item.id}
            {...{ ...props, index, shelfY, measured, types }}
          />
        );
      })}
      {frame >= VOLUME_CUES.pieces ? (
        <ShelfTotal {...{ ...props, shelfY, getLaid }} />
      ) : null}
    </g>
  );
}
