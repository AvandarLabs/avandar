import { propEq } from "@avandar/utils";
import { CARD, CARD_PADDING, CARD_ROOMS, getCardPlace } from "./draftLayout";
import { getTransfer } from "./draftSchedule";
import { getDraftItems } from "./getDraftItems";
import { PhraseCopy } from "./PhraseCopy";
import type { PlacedPhrasePart } from "./getPhrasePositionsFromSentenceParts";
import type { Input } from "./UtteranceToModelDraft.schema";
import type { ReactNode } from "react";

/** The phrases that are on their way to their cards. */
export function PhraseCopies({
  frame,
  input,
  parts,
}: Readonly<{
  frame: number;
  input: Input;
  parts: readonly PlacedPhrasePart[];
}>): ReactNode {
  return getDraftItems(input).map((item) => {
    const partIndex = parts.findIndex(propEq("id", item.partId));
    const { cue, land } = getTransfer({ input, item });
    if (partIndex < 0 || frame < cue || frame >= land) {
      return null;
    }
    const { x, y } = getCardPlace({ input, item });
    const isRelation = item.kind === "relationships";
    return (
      <PhraseCopy
        key={item.id}
        {...{ frame, partIndex }}
        start={cue}
        duration={land - cue}
        source={parts[partIndex]}
        itemId={item.id}
        slotId={`draft.${item.kind}.${item.index}.copy`}
        x={isRelation ? x + CARD.width / 4 : x + CARD_PADDING}
        y={y + CARD_ROOMS.label.y}
      />
    );
  });
}
