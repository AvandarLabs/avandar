import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { GenericText } from "../../graphics-common/GenericText";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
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
 * Renders one checked net-accounting operator symbol (`−` or `=`) while
 * preserving exact Classic native `<text>` attributes.
 */
export function CarbonCheckedOperatorMark({
  slotId,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slot = useStockRawTextSlot(slotId);
  const measured = getStockTextLayoutFromSlot(slot);
  if (!measured.ok) {
    throw new Error(_formatIssues(measured.issues));
  }
  if (measured.value.profile === "generic") {
    return (
      <GenericText
        x={slot.x}
        y={slot.y}
        anchor="start"
        fill={tokens.color.text}
        role={slot.role}
        style={measured.value.style}
        run={measured.value.layout.lines[0]?.run}
        slotId={slot.slotId}
      >
        {slot.text}
      </GenericText>
    );
  }
  return (
    <text
      x={slot.x}
      y={slot.y}
      fill={tokens.color.text}
      fontFamily={tokens.text.graphic.secondary.fontFamily}
      fontWeight={tokens.text.graphic.secondary.fontWeight}
      fontSize={tokens.text.graphic.secondary.fontSize}
    >
      {slot.text}
    </text>
  );
}
