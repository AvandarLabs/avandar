import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ProvenancePeelback.schema";
import type { ReactNode, ComponentProps } from "react";

type Props = {
  summary: Input["summary"];
  accent: string;
  bounds: StockTextRectangle;
};
/** Where the claim's words end, above the citation mark. */
const BOTTOM = 212;

/**
 * The claim's label and its statement. Each keeps to its own room, however far
 * apart a theme sets the lines.
 */
export function SummaryCopy({
  summary,
  accent,
  bounds,
}: Readonly<Props>): ReactNode {
  const slots: Array<ComponentProps<typeof LabelInRoom>> = [
    {
      text: summary.label,
      x: 16,
      y: 28,
      width: 368,
      fontSize: 18 as const,
      maxLines: 3,
      bottom: 74,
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
      bottom: BOTTOM,
      fit: { slotId: "summary.text", fieldPath: ["summary", "text"], bounds },
    },
  ];
  return (
    <g data-copy-block="summary" data-bottom={BOTTOM}>
      {slots.map((slot) => {
        return <LabelInRoom key={slot.y} {...slot} />;
      })}
    </g>
  );
}
