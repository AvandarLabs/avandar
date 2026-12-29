import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { useCustodyLabel } from "./useCustodyLabel";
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

/** Authored words on up to three lines, for headings and the legend. */
export function SceneLabel(props: Readonly<Props>): ReactNode {
  return <PaintedFitText fitted={useCustodyLabel(props)} />;
}
