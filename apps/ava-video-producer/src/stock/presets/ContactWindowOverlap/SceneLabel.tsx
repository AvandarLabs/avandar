import { FitText } from "../../primitives/FitText/FitText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import type { ReactNode } from "react";

type Props = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  lines?: number;
  color?: string;
};
/** Fixed readable labels preserve original authored copy in aria. */
export function SceneLabel({
  text,
  fieldPath,
  x,
  y,
  width,
  lines = 3,
  color,
}: Readonly<Props>): ReactNode {
  return (
    <FitText
      text={text}
      fit={{
        slotId: fieldPath.join("."),
        fieldPath,
        bounds: STOCK_TEXT_CANVAS,
      }}
      x={x}
      y={y}
      width={width}
      fontSize={12}
      maxLines={lines}
      breakLongWords
      normalizeWhitespace
      color={color}
    />
  );
}
