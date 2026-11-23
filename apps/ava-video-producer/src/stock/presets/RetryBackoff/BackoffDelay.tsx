import { FitText } from "../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import type { Input } from "./RetryBackoff.schema";
import type { ReactNode } from "react";

type Props = { input: Input; index: number; x: number };
/** Fixed wait values sit outside the proportionally sized brackets. */
export function BackoffDelay({ input, index }: Readonly<Props>): ReactNode {
  const value = useStockWrappedTextSlot(`attempts.${index}.delayAfter`);
  const unit = useStockWrappedTextSlot(`attempts.${index}.delayUnit`);
  const attempt = input.attempts[index];
  return (
    <g>
      <FitText
        slotContext={value}
        text={String(attempt.delayAfter)}
        x={value.x}
        y={value.y}
        width={value.width}
        maxLines={1}
        fontSize={16}
        normalizeWhitespace
      />
      <FitText
        slotContext={unit}
        text={input.delayUnit}
        x={unit.x}
        y={unit.y}
        width={unit.width}
        maxLines={2}
        fontSize={14}
        normalizeWhitespace
        breakLongWords
      />
    </g>
  );
}
