import { FitText } from "../../primitives/FitText/FitText";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getLocalCopyBoundsWithinCanvas } from "./getLocalCopyBoundsWithinCanvas";
import type { ReactNode } from "react";

type Props = {
  label: string;
  frame: number;
  accent: string;
  origin: { x: number; y: number };
};
/** A literal citation tab meets the summary's right edge. */
export function CitationTab({
  label,
  frame,
  accent,
  origin,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const tab = { x: 16, y: 220, width: 384, height: 30 };
  return (
    <g opacity={motion.ramp(frame, 82, motion.scale(22))}>
      <StockRect
        data-citation-tab="summary-edge"
        {...tab}
        fill={tokens.color.surface}
        stroke={accent}
      />
      <FitText
        text={label}
        x={32}
        y={242}
        width={352}
        fontSize={12}
        maxLines={1}
        fit={{
          slotId: "citationLabel",
          fieldPath: ["citationLabel"],
          bounds: getLocalCopyBoundsWithinCanvas(
            {
              x: tab.x + 0.5,
              y: tab.y + 0.5,
              width: tab.width - 1,
              height: tab.height - 1,
            },
            origin,
          ),
        }}
        breakLongWords
        normalizeWhitespace
        color={accent}
      />
    </g>
  );
}
