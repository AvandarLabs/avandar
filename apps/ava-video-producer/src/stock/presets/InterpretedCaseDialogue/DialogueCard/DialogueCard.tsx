import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { ROLE_MARK_SIZE } from "../getDialogueLayout";
import { RoleMark } from "../RoleMark";
import { CardOutline } from "./CardOutline";
import { useCardWording } from "./useCardWording";
import type { CardPlace, WordingRole } from "../getDialogueLayout";
import type { Input } from "../InterpretedCaseDialogue.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  turnIndex: number;
  role: WordingRole;
  place: CardPlace;
  opacity: number;
  accent: string;
};

/**
 * From the card's upper right corner to its mark, which stands beside the
 * language. The longest names need the whole row above it.
 */
const MARK_INSET = { x: 14, y: 26 };

/**
 * One wording: who said it first, the language it is in here, and the words.
 * An interpretation keeps the name of the speaker and has a finer outline.
 */
export function DialogueCard({
  input,
  turnIndex,
  role,
  place,
  opacity,
  accent,
}: Readonly<Props>): ReactNode {
  const { speaker, language, words, wordsY } = useCardWording({
    input,
    turnIndex,
    role,
    place,
  });
  const turn = input.turns[turnIndex];
  return (
    <g
      data-wording={role}
      data-speaker={turn.speaker}
      data-turn={turn.id}
      opacity={opacity}
    >
      <CardOutline {...{ role, place, accent }} turnId={turn.id} />
      <PaintedFitText fitted={speaker} />
      <PaintedFitText fitted={language} />
      <PaintedFitText fitted={words} position={{ y: wordsY }} />
      <RoleMark
        {...{ role, accent }}
        x={place.left + place.width - MARK_INSET.x - ROLE_MARK_SIZE.width}
        y={place.top + MARK_INSET.y}
      />
    </g>
  );
}
