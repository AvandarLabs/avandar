import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { GenericCargoRawText } from "../GenericCargoRawText";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  index: number;
  accent: string;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

function _formatIssues(
  issues: ReadonlyArray<{ item: string; slotId: string; reason: string }>,
): string {
  return issues
    .map((issue) => {
      return `${issue.item}/${issue.slotId}: ${issue.reason}`;
    })
    .join("\n");
}

/**
 * Renders one checked parcel legend numeral while keeping Classic SVG
 * attributes byte-identical.
 */
export function CargoParcelLegendOrdinal({
  index,
  accent,
  tokens,
}: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(`parcels.${index}.legendOrdinal`);
  const measured = getStockTextLayoutFromSlot(slot);
  if (!measured.ok) {
    throw new Error(_formatIssues(measured.issues));
  }
  if (measured.value.profile === "generic") {
    return (
      <GenericCargoRawText
        slot={slot}
        fill={accent}
        style={measured.value.style}
        run={measured.value.layout.lines[0]?.run}
      />
    );
  }
  return (
    <text
      x={40 + index * 230}
      y={505}
      fill={accent}
      fontFamily={tokens.text.graphic.secondary.fontFamily}
      fontWeight={tokens.text.graphic.secondary.fontWeight}
      fontSize={tokens.text.graphic.secondary.fontSize}
    >
      {index + 1}
    </text>
  );
}
