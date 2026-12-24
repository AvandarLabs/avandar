import { FitText } from "../../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ChartLayout } from "../getChartLayoutFromInput";
import type { ReactNode } from "react";

type Props = { text: string; plot: ChartLayout["plot"] };

/** A fitted size, which `FitText` checks against measured widths. */
const UNIT_FONT_SIZE = 14;

/** The unit of the scale, centered under the plot. */
export function ChartUnitLabel({ text, plot }: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  return (
    <FitText
      text={text}
      fit={{ slotId: "unitLabel", fieldPath: ["unitLabel"] }}
      x={(plot.left + plot.right) / 2}
      y={582}
      width={600}
      fontSize={UNIT_FONT_SIZE}
      maxLines={1}
      breakLongWords
      normalizeWhitespace
      anchor="middle"
      color={color.textMuted}
    />
  );
}
