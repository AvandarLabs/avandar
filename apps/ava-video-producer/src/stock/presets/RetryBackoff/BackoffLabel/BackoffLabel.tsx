import { FitText } from "../../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BackoffGeometry } from "../BackoffGeometry";
import { SlotText } from "./SlotText";
import type { Input } from "../RetryBackoff.schema";
import type { ReactNode } from "react";

type Props = { input: Input; index: number; accent: string };
/** External attempt copy never widens the quantitative waiting intervals. */
export function BackoffLabel({
  input,
  index,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const attempt = input.attempts[index];
  const isFinal = index === input.attempts.length - 1;
  return (
    <g>
      <rect
        data-attempt-label-slot={index}
        {...BackoffGeometry.slot(index)}
        rx={scales.corner(tokens.corner.label)}
        fill={tokens.color.surface}
      />
      {input.showAttemptLabels ? (
        <SlotText text={attempt.label} slotId={`attempts.${index}.label`} />
      ) : undefined}
      <SlotText
        slotId={`attempts.${index}.outcome`}
        text={input.outcomeLabels[attempt.outcome]}
        color={isFinal ? accent : tokens.color.textMuted}
      />
    </g>
  );
}
