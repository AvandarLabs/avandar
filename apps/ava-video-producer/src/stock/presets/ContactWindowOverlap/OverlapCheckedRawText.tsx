import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GenericOverlapRawText } from "./GenericOverlapRawText";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  roleName: "body" | "data" | "label";
  anchor?: "end";
  overlapCountIndex?: number;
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
 * Renders one checked raw `contact-window-overlap` `<text>` element while
 * preserving exact Classic SVG attributes on legacy themes.
 */
export function OverlapCheckedRawText({
  slotId,
  roleName,
  anchor,
  overlapCountIndex,
}: Readonly<Props>): ReactNode {
  const slot = useStockRawTextSlot(slotId);
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const role = tokens.text.graphic[roleName];
  const measured = getStockTextLayoutFromSlot(slot);
  if (!measured.ok) {
    throw new Error(_formatIssues(measured.issues));
  }
  if (measured.value.profile === "generic") {
    return (
      <GenericOverlapRawText
        slot={slot}
        fill={tokens.color.text}
        overlapCountIndex={overlapCountIndex}
        style={measured.value.style}
        run={measured.value.layout.lines[0]?.run}
      />
    );
  }
  return (
    <text
      data-overlap-count={overlapCountIndex}
      x={slot.x}
      y={slot.y}
      fill={tokens.color.text}
      fontFamily={role.fontFamily}
      fontWeight={role.fontWeight}
      fontSize={role.fontSize}
      textAnchor={anchor}
    >
      {slot.text}
    </text>
  );
}
