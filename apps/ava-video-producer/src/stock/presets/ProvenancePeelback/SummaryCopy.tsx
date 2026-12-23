import { FitText } from "../../primitives/FitText/FitText";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ProvenancePeelback.schema";
import type { ReactNode, ComponentProps } from "react";

type Props = {
  summary: Input["summary"];
  accent: string;
  bounds: StockTextRectangle;
};
/**
 * Fixed-size summary copy reserves its full accepted worst-case line height.
 */
export function SummaryCopy({
  summary,
  accent,
  bounds,
}: Readonly<Props>): ReactNode {
  const slots: Array<ComponentProps<typeof FitText>> = [
    {
      text: summary.label,
      x: 16,
      y: 28,
      width: 368,
      fontSize: 18 as const,
      maxLines: 3,
      fit: { slotId: "summary.label", fieldPath: ["summary", "label"], bounds },
      color: accent,
    },
    {
      text: summary.text,
      x: 16,
      y: 96,
      width: 368,
      fontSize: 14 as const,
      maxLines: 7,
      fit: { slotId: "summary.text", fieldPath: ["summary", "text"], bounds },
    },
  ];
  return (
    <g data-copy-block="summary" data-bottom={212}>
      {slots.map((slot) => {
        return (
          <FitText key={slot.y} {...slot} breakLongWords normalizeWhitespace />
        );
      })}
    </g>
  );
}
