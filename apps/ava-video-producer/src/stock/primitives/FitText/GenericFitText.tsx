import { getTextPresentationFromRun } from "../../../textMetrics/theme/getTextPresentationFromRun";
import { GenericFitTextLine } from "./GenericFitTextLine";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  fitted: StockTextLayout & { profile: "generic" };
  color: string;
  slotId?: string;
};

/** Paints measured stock lines at authored baselines and whole-run anchors. */
export function GenericFitText({
  fitted,
  color,
  slotId,
}: Readonly<Props>): ReactNode {
  const { slot, layout, style } = fitted;
  const firstBaseline = layout.lines[0]?.baseline ?? 0;
  const attributes = getTextPresentationFromRun({ style });
  return (
    <text
      data-text-slot={slotId}
      style={attributes.attributes}
      aria-label={slot.text}
      fill={color}
      textAnchor="start"
    >
      {layout.lines.map((line) => {
        return (
          <GenericFitTextLine
            key={line.start}
            fitted={fitted}
            line={line}
            firstBaseline={firstBaseline}
          />
        );
      })}
    </text>
  );
}
