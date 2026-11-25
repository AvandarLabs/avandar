import { FitText } from "../../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { type Props as CleanupEditExplanationSharedProps } from "./CleanupEditExplanationShared.types";
import type { ReactNode } from "react";

type Props = {
  row: CleanupEditExplanationSharedProps["row"];
  index: number;
  isInline: boolean;
};

/** The row's edit explanation, inline beside the ghost or under its lane. */
export function EditValue({
  row,
  index,
  isInline,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slot = useStockWrappedTextSlot(`rows.${index}.editLabel`);
  return (
    <g data-edit-value={row.id}>
      <FitText
        slotContext={slot}
        text={row.editLabel}
        x={isInline ? 514 : 88}
        y={isInline ? 22 : 62}
        width={352}
        fontSize={12}
        maxLines={2}
        breakLongWords
        normalizeWhitespace
        color={tokens.color.textMuted}
      />
    </g>
  );
}
