import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  fit: TextFitHint;
  x: number;
  /** The first baseline. */
  y: number;
  width: number;
  /** Where the room under the label ends. */
  bottom: number;
  anchor?: "start" | "middle";
};

/** The type size of every caption. */
const TYPE_SIZE = 12;

/**
 * Authored words on up to three lines, for headings and the legend. They keep
 * the theme's line height as long as nothing under them is in the way.
 */
export function SceneLabel(props: Readonly<Props>): ReactNode {
  return <LabelInRoom {...props} fontSize={TYPE_SIZE} maxLines={3} />;
}
