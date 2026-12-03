import { StockCheckedLabel } from "../../primitives/StockCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
};

/**
 * Paints one checked `interpreted-case-dialogue` label via `FitText` so
 * grouped `<LabelSlots>` Classic SVG markup remains byte-identical.
 */
export function DialogueCheckedLabel({ slotId }: Readonly<Props>): ReactNode {
  return <StockCheckedLabel slotId={slotId} />;
}
