import { FitText } from "../../primitives/FitText/FitText";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  fit: TextFitHint;
  text: string;
  x: number;
  y: number;
  width: number;
  lines?: number;
  color?: string;
  anchor?: "start" | "middle" | "end";
};
/** Fixed readable labels preserve original authored copy in aria. */
export function SceneLabel({
  fit,
  text,
  x,
  y,
  width,
  lines = 3,
  color,
  anchor,
}: Readonly<Props>): ReactNode {
  return (
    <FitText
      fit={fit}
      text={text}
      x={x}
      y={y}
      width={width}
      fontSize={12}
      maxLines={lines}
      breakLongWords
      normalizeWhitespace
      color={color}
      anchor={anchor}
    />
  );
}
