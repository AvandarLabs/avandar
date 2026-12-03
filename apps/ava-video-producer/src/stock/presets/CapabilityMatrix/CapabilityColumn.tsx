import { FitText } from "../../primitives/FitText/FitText";
import { SketchedShape } from "../../primitives/SketchedShape";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./CapabilityMatrix.schema";
import type { ReactNode } from "react";

type Props = {
  option: Input["options"][number];
  index: number;
  columnWidth: number;
  height: number;
};
/** One option heading aligns with its table column. */
export function CapabilityColumn({
  option,
  index,
  columnWidth,
  height,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const x = 302 + columnWidth * index;
  const label = {
    text: option.label,
    x: x + columnWidth / 2,
    y: 108,
    width: columnWidth - 24,
    fontSize: 18 as const,
    maxLines: 3,
  };
  const slot = useStockWrappedTextSlot(`options.${option.id}.label`);
  return (
    <g aria-label={option.label}>
      <FitText
        slotContext={slot}
        {...label}
        breakLongWords
        normalizeWhitespace
        anchor="middle"
      />
      <SketchedShape
        shape={{ kind: "line", x1: x, x2: x, y1: 176, y2: 176 + height }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.line}
      />
    </g>
  );
}
