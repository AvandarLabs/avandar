import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { WORDS } from "./useClassroomType";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ClassroomType } from "./useClassroomType";
import type { ReactNode } from "react";

type Props = {
  /** What the label says, which is where it stands and how large it is. */
  word: "title" | "phase" | "adaptation" | "caption";
  type: ClassroomType;
  text: string;
  /** The theme's color for exact data by default. */
  color?: string;
  fit: TextFitHint;
  /** How far right of its usual place it stands. */
  shift?: number;
};

/** One of the labels above and below the room. */
export function RoomLabel({
  word,
  type,
  text,
  color,
  fit,
  shift = 0,
}: Readonly<Props>): ReactNode {
  const { x, y, ...room } = WORDS[word];
  const { fontSize, drop } = type[word];
  return (
    <LabelInRoom
      {...room}
      {...{ text, color, fontSize, fit }}
      x={x + shift}
      y={y + drop}
    />
  );
}
