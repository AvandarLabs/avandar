import { getTextPresentationFromRun } from "../../../../textMetrics/theme/getTextPresentationFromRun";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GenericSentenceTextLines } from "./GenericSentenceTextLines";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  /** The sentence with its blanks as they were written. */
  sentence: string;
  measured: StockTextLayout & { profile: "generic" };
};

/**
 * Paints the checked sentence as one measured `<text>` element with positioned
 * `<tspan>` glyphs.
 */
export function GenericSentenceSpans({
  sentence,
  measured: { slot, layout, style },
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const attributes = getTextPresentationFromRun({ style });
  const { role } = slot;
  return (
    <text
      data-text-slot={slot.slotId}
      style={attributes.attributes}
      aria-label={sentence}
      fill={tokens.color.text}
      fillOpacity={role.alpha < 1 ? role.alpha : undefined}
      stroke={role.strokeWidth ? tokens.color.text : undefined}
      strokeWidth={role.strokeWidth}
      paintOrder={role.strokeWidth ? "stroke" : undefined}
      textAnchor="start"
    >
      <GenericSentenceTextLines
        lines={layout.lines}
        style={style}
        x={slot.x}
        y={slot.y}
      />
    </text>
  );
}
