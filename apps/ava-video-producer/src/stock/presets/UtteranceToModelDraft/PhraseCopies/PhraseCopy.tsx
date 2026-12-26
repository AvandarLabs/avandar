import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { PhraseSlip } from "./PhraseSlip";
import { usePhrasePose } from "./usePhrasePose";
import { usePhraseText } from "./usePhraseText";
import type { DraftItem } from "../getDraftItems";
import type { PlacedPhrasePart } from "../getPhrasePositionsFromSentenceParts";
import type { DraftType } from "../useDraftType";
import type { Input } from "../UtteranceToModelDraft.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  accent: string;
  item: DraftItem;
  parts: readonly PlacedPhrasePart[];
  /** Which of them travels. */
  partIndex: number;
  type: DraftType;
};

/**
 * A copy of a phrase on its way. It ends where the label of its card starts,
 * so the card can take over from one frame to the next.
 */
export function PhraseCopy({
  accent,
  item,
  ...way
}: Readonly<Props>): ReactNode {
  const { parts, partIndex } = way;
  const { point, opacity } = usePhrasePose({ ...way, item });
  const fitted = usePhraseText({ item, point, parts, partIndex });
  const color = useCardInk("copy");
  return (
    <g
      data-phrase-copy={item.id}
      opacity={opacity}
      transform={`translate(${point.x} ${point.y})`}
    >
      {fitted ? <PhraseSlip {...{ fitted, accent }} /> : undefined}
      <PaintedFitText {...{ fitted, color }} position={{ x: 0, y: 0 }} />
    </g>
  );
}
