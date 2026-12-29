import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { getTransfer } from "../getTransfer";
import { PhraseSlip } from "./PhraseSlip";
import { usePhrasePose } from "./usePhrasePose";
import { usePhraseWay } from "./usePhraseWay";
import type { Edges } from "../draftLayoutHelpers";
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
  /** The part of the stage that the draft's title keeps for itself. */
  title: Edges;
};

/**
 * A copy of a phrase on its way. It ends where the label of its card starts,
 * so the card can take over from one frame to the next.
 */
export function PhraseCopy({
  frame,
  accent,
  ...route
}: Readonly<Props>): ReactNode {
  const { item } = route;
  const { way, fitted, box } = usePhraseWay(route);
  const transfer = getTransfer(item);
  const { point, opacity } = usePhrasePose({ frame, way, transfer });
  const color = useCardInk("copy");
  return (
    <g
      data-phrase-copy={item.id}
      opacity={opacity}
      transform={`translate(${point.x} ${point.y})`}
    >
      {fitted ? <PhraseSlip {...{ box, accent }} /> : undefined}
      <PaintedFitText {...{ fitted, color }} position={{ x: 0, y: 0 }} />
    </g>
  );
}
