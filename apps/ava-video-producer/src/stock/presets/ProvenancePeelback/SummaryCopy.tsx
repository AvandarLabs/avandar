import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { Input } from "./ProvenancePeelback.schema";
import type { ReactNode, ComponentProps } from "react";

type Props = { summary: Input["summary"]; accent: string };
/**
 * Fixed-size summary copy reserves its full accepted worst-case line height.
 */
export function SummaryCopy({ summary, accent }: Readonly<Props>): ReactNode {
  const labelSlot = useStockWrappedTextSlot("summary.label");
  const textSlot = useStockWrappedTextSlot("summary.text");
  const slots: Array<ComponentProps<typeof FitText>> = [
    {
      text: summary.label,
      x: 16,
      y: 28,
      width: 368,
      fontSize: 18 as const,
      maxLines: 3,
      color: accent,
      slotContext: labelSlot,
    },
    {
      text: summary.text,
      x: 16,
      y: 96,
      width: 368,
      fontSize: 14 as const,
      maxLines: 7,
      slotContext: textSlot,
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
