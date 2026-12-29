import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { NOTE_HEIGHT } from "./getFeedbackNoteFromSchedule";
import { NoteSheet } from "./NoteSheet";
import { NoteTether } from "./NoteTether";
import type { FeedbackNotePose } from "./getFeedbackNoteFromSchedule";
import type { ReactNode } from "react";

type Props = {
  /** Its round, which it keeps in the trail. */
  index: number;
  text: string;
  note: FeedbackNotePose;
};

/** A note's corner before the corner style scales it. */
const NOTE_CORNER = 6;

/** How the note's words are set, from its own corner. */
const WORDS = { dx: 16, dy: 27, bottom: NOTE_HEIGHT - 6 };
const TYPE = { width: 288, fontSize: 16, maxLines: 3 } as const;

/** The reviewer's note, on its card or on its way to its slot. */
export function FeedbackNote({
  index,
  text,
  note,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const radius = GraphicThemeHooks.useGraphicShapeScales().corner(NOTE_CORNER);
  const { x, y, width, opacity, isAttached } = note;
  const container = {
    left: x,
    top: y,
    width,
    height: NOTE_HEIGHT,
    radius,
    stroke: 1.5,
  };
  return (
    <g data-feedback-note={index} data-x={x} data-y={y} opacity={opacity}>
      {isAttached ? <NoteTether index={index} note={note} /> : undefined}
      <NoteSheet index={index} note={note} radius={radius} />
      <LabelInRoom
        fit={{
          slotId: `rounds.${index}.feedback`,
          fieldPath: ["rounds", index, "feedback"],
          container,
        }}
        text={text}
        x={x + WORDS.dx}
        y={y + WORDS.dy}
        bottom={y + WORDS.bottom}
        {...TYPE}
        color={color.highlight}
      />
    </g>
  );
}
