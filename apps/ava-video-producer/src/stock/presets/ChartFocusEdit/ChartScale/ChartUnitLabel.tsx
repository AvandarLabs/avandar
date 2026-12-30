import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ChartLabel } from "../chartLabels/ChartLabel";
import type { ChartLayout } from "../getChartLayoutFromInput";
import type { ReactNode } from "react";

type Props = { text: string; plot: ChartLayout["plot"] };

/** Its baseline, and its room between the scale and the frame's edge. */
const ROOM = { y: 582, width: 600, maxLines: 1, top: 556, bottom: 596 };

/** The unit of the scale, centered under the plot. */
export function ChartUnitLabel({ text, plot }: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  return (
    <ChartLabel
      room={{
        ...ROOM,
        text,
        x: (plot.left + plot.right) / 2,
        anchor: "middle",
        fit: { slotId: "unitLabel", fieldPath: ["unitLabel"] },
      }}
      color={color.textMuted}
    />
  );
}
