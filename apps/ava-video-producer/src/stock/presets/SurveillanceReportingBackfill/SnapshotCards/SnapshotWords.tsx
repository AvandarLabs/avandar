import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { CARD } from "../backfillPlaces.constants";
import { MOST_LINES, WORDS_WIDTH } from "./getCardLayoutFromWords";
import type { CardLayout, CardWords } from "./getCardLayoutFromWords";
import type { ReactNode } from "react";

type Props = {
  id: "earlier" | "revised";
  index: 0 | 1;
  words: CardWords;
  layout: CardLayout;
};

/** What a snapshot is, and up to when it counts. */
export function SnapshotWords({
  id,
  index,
  words: { title, cutoff },
  layout: { fontSize, words: places },
}: Readonly<Props>): ReactNode {
  const label = {
    fontSize,
    color: useCardInk("surface"),
    x: CARD.x[id] + CARD.padding,
    width: WORDS_WIDTH,
    maxLines: MOST_LINES,
  };
  return (
    <g>
      <LabelInRoom
        {...{ ...label, ...places[index].title }}
        text={title}
        fit={{ slotId: `copy.${id}`, fieldPath: ["copy", id] }}
      />
      <LabelInRoom
        {...{ ...label, ...places[index].cutoff }}
        text={cutoff}
        fit={{
          slotId: `snapshots.${index}.label`,
          fieldPath: ["snapshots", index, "label"],
        }}
      />
    </g>
  );
}
