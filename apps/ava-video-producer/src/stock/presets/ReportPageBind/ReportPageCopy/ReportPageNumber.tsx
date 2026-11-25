import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GenericReportPageNumber } from "./GenericReportPageNumber";
import type { ReactNode } from "react";

type Props = {
  index: number;
  margins: number;
  accent: string;
};

/**
 * Renders the checked section page number in local page coordinates while
 * preserving exact Classic SVG attributes on legacy themes.
 */
export function ReportPageNumber({
  index,
  margins,
  accent,
}: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(`sections.${index}.pageNumber`);
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const measured = getStockTextLayoutFromSlot(slot);
  if (!measured.ok) {
    const { item, slotId, reason, message } = measured.issues[0];
    throw new Error(message ?? `Text slot ${item}/${slotId}: ${reason}`);
  }
  const pageNumber = index + 1;
  if (measured.value.profile === "generic") {
    return (
      <GenericReportPageNumber
        slot={slot}
        pageNumber={pageNumber}
        x={-4}
        y={112}
        fill={accent}
        opacity={margins}
        style={measured.value.style}
        run={measured.value.layout.lines[0]?.run}
      />
    );
  }
  return (
    <text
      data-page-number={pageNumber}
      x={-4}
      y={112}
      fill={accent}
      fontFamily={data.fontFamily}
      fontWeight={data.fontWeight}
      fontSize={data.fontSize}
      textAnchor="middle"
      opacity={margins}
    >
      {pageNumber}
    </text>
  );
}
