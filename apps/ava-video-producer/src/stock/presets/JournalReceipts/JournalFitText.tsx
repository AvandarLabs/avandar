import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { useLabelInRoom } from "../../primitives/LabelInRoom/useLabelInRoom";
import type { FitText } from "../../primitives/FitText/FitText";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  ComponentProps<typeof FitText>,
  "text" | "x" | "y" | "width" | "fontSize" | "maxLines" | "color" | "anchor"
> & {
  slotId: string;
  /** Where the room under the label ends, in its owner's coordinates. */
  bottom: number;
  fieldPath: ReadonlyArray<string | number>;
  canvasOffset: { x: number; y: number };
  container?: TextFitContainer;
};

function _toCanvasContainer({
  container,
  offset,
}: Readonly<{ container: Props["container"]; offset: Props["canvasOffset"] }>):
  | TextFitContainer
  | undefined {
  return (
    container && {
      ...container,
      left: container.left + offset.x,
      top: container.top + offset.y,
    }
  );
}

/**
 * A label of a note or a receipt, measured where it stands on the stage and
 * painted in its owner's own coordinates. Its lines only move closer together
 * when they would not end above `bottom`.
 */
export function JournalFitText({
  slotId,
  fieldPath,
  canvasOffset,
  container,
  color,
  bottom,
  ...label
}: Readonly<Props>): ReactNode {
  const fitted = useLabelInRoom({
    ...label,
    x: label.x + canvasOffset.x,
    y: label.y + canvasOffset.y,
    bottom: bottom + canvasOffset.y,
    fit: {
      slotId,
      fieldPath,
      container: _toCanvasContainer({ container, offset: canvasOffset }),
    },
  });
  return (
    <PaintedFitText
      fitted={fitted}
      position={{ x: label.x, y: label.y }}
      color={color}
    />
  );
}
