import { FitText } from "../../../primitives/FitText/FitText";
import { useFeedbackTextSlot } from "../useFeedbackTextSlot";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  label: string;
  roundIndex: number;
  x: number;
  color: ReturnType<
    typeof GraphicThemeHooks.useGraphicTokens
  >["color"]["textMuted"];
};

/**
 * Renders the active review round label above the travelling draft for
 * `CurrentReviewRound`.
 */
export function CurrentReviewRoundLabel({
  label,
  roundIndex,
  x,
  color,
}: Readonly<Props>): ReactNode {
  const slotContext = useFeedbackTextSlot(`rounds.${roundIndex}.label`, x);
  return (
    <FitText
      slotContext={slotContext}
      text={label}
      x={x + 150}
      y={208}
      width={300}
      fontSize={14}
      maxLines={1}
      anchor="middle"
      breakLongWords
      normalizeWhitespace
      color={color}
    />
  );
}
