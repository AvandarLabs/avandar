import { type FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import { FractionMaterialTranslationFitText } from "./FractionMaterialTranslationFitText";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  text: string;
  fieldPath: ReadonlyArray<string | number>;
  slotId?: string;
  canvasOffset?: { x: number; y: number };
  container?: TextFitContainer;
  slot: readonly [
    x: number,
    y: number,
    width: number,
    size: FitTextSize,
    lines: number,
  ];
  anchor?: "start" | "middle" | "end";
  color?: string;
};
/** Fixed scene text slots retain complete authored copy and whole graphemes. */
export function SceneText({
  text,
  slot,
  anchor,
  color,
  fieldPath,
  slotId = fieldPath.join("."),
  canvasOffset = { x: 0, y: 0 },
  container,
}: Readonly<Props>): ReactNode {
  const [x, y, width, fontSize, maxLines] = slot;
  return (
    <FractionMaterialTranslationFitText
      text={text}
      x={x}
      y={y}
      width={width}
      fontSize={fontSize}
      maxLines={maxLines}
      anchor={anchor}
      color={color}
      {...{ slotId, fieldPath, canvasOffset, container }}
    />
  );
}
