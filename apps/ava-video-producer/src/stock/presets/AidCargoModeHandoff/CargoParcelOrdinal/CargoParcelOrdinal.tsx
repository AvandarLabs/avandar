import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { GenericCargoRawText } from "../GenericCargoRawText";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  parcelIndex: number;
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

/** Renders the value label with authored geometry. */
export function CargoParcelOrdinal({
  tokens,
  parcelIndex,
}: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(`parcels.${parcelIndex}.ordinal`);
  const measured = getStockTextLayoutFromSlot(slot);
  if (!measured.ok) {
    throw new Error(_formatIssues(measured.issues));
  }
  if (measured.value.profile === "generic") {
    return (
      <GenericCargoRawText
        slot={slot}
        fill={tokens.color.text}
        style={measured.value.style}
        run={measured.value.layout.lines[0]?.run}
      />
    );
  }
  return (
    <text
      x={6}
      y={10}
      fontFamily={tokens.text.graphic.value.fontFamily}
      fontWeight={tokens.text.graphic.value.fontWeight}
      fontSize={tokens.text.graphic.value.fontSize}
      fill={tokens.color.text}
      textAnchor="middle"
    >
      {parcelIndex + 1}
    </text>
  );
}
