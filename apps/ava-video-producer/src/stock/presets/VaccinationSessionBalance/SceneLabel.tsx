import { FitText } from "../../primitives/FitText/FitText";
import { SESSION_LABEL } from "./sessionGeometry.constants";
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
  lines = SESSION_LABEL.maxLines,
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
      {...SESSION_LABEL}
      maxLines={lines}
      color={color}
      anchor={anchor}
    />
  );
}
