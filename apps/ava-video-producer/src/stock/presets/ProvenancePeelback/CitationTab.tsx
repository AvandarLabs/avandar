import { FitText } from "../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AccentedBox } from "./AccentedBox";
import { getLocalCopyBoundsWithinCanvas } from "./getLocalCopyBoundsWithinCanvas";
import { getPeelbackScheduleFromMotion } from "./getPeelbackScheduleFromMotion";
import { usePeelbackOpacity } from "./usePeelbackOpacity";
import type { ReactNode } from "react";

type Props = {
  label: string;
  frame: number;
  accent: string;
  origin: { x: number; y: number };
};

const TAB = { x: 16, y: 220, width: 384, height: 30 };

/**
 * The citation mark on the claim's lower edge. It is there before the sheets
 * open, and takes the accent together with the source it stands for.
 */
export function CitationTab({
  label,
  frame,
  accent,
  origin,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { getOpacity, isDrawn } = usePeelbackOpacity(frame);
  const { mark, others } = getPeelbackScheduleFromMotion(motion);
  const inside = {
    x: TAB.x + 0.5,
    y: TAB.y + 0.5,
    width: TAB.width - 1,
    height: TAB.height - 1,
  };
  return isDrawn(mark) ? (
    <g data-citation-mark="" opacity={getOpacity(mark)}>
      <AccentedBox
        data-citation-tab="summary-edge"
        box={TAB}
        accent={accent}
        accentOpacity={getOpacity(others)}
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
          bounds: getLocalCopyBoundsWithinCanvas(inside, origin),
        }}
        breakLongWords
        normalizeWhitespace
        color={tokens.color.textMuted}
      />
    </g>
  ) : undefined;
}
