import { Motion } from "../../../motion";
import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { Input } from "./ChartFocusEdit.schema";
import type { ReactNode } from "react";

type Props = {
  category: Input["categories"][number];
  index: number;
  direct: number;
  y: number;
};
/** A fixed text slot moves intact into a direct reading position. */
export function CategoryLabel({
  category,
  index,
  direct,
  y,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(`categories.${index}.label`);
  return (
    <g
      data-category-label={category.id}
      transform={`translate(${Motion.mix({
        t: direct,
        from: 20,
        to: 156,
      })} ${y + 15})`}
    >
      <FitText
        slotContext={slot}
        text={category.label}
        x={0}
        y={0}
        width={176}
        fontSize={14}
        maxLines={3}
        breakLongWords
        normalizeWhitespace
      />
    </g>
  );
}
