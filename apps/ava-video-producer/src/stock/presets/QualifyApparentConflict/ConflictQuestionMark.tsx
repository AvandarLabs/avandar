import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GenericQuestionMark } from "./GenericQuestionMark";
import type { ReactNode } from "react";

type Props = {
  opacity: number;
};

/**
 * Paints the centered opening question mark for `ContextQuestion`, keeping
 * Classic SVG attributes verbatim and drawing measured spans on curated faces.
 */
export function ConflictQuestionMark({ opacity }: Readonly<Props>): ReactNode {
  const mark = GraphicThemeHooks.useGraphicTokens().text.graphic.mark;
  const slot = useStockRawTextSlot("mark");
  const measured = getStockTextLayoutFromSlot(slot);
  if (!measured.ok) {
    throw new Error(
      measured.issues
        .map((issue) => {
          return `${issue.item}/${issue.slotId}: ${issue.reason}`;
        })
        .join("\n"),
    );
  }
  if (measured.value.profile === "classic") {
    return (
      <text
        x={480}
        y={270}
        fill={mark.color}
        fontSize={mark.fontSize}
        fontFamily={mark.fontFamily}
        fontWeight={mark.fontWeight}
        textAnchor="middle"
        opacity={opacity}
        aria-hidden="true"
      >
        ?
      </text>
    );
  }
  return (
    <GenericQuestionMark
      slot={slot}
      color={mark.color}
      opacity={opacity}
      style={measured.value.style}
      run={measured.value.layout.lines[0]?.run}
    />
  );
}
