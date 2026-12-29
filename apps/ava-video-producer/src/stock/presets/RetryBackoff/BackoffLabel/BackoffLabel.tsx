import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SlotText } from "./SlotText";
import type {
  TextFitContainer,
  TextFitHint,
} from "../../../textFit/textFit.types";
import type { Input } from "../RetryBackoff.schema";
import type { ReactNode } from "react";

type Props = { input: Input; index: number; accent: string };

function _createAttemptPanel({
  index,
  radius,
}: Readonly<{ index: number; radius: number }>): TextFitContainer {
  return {
    left: 40 + index * 220,
    top: 416,
    width: 190,
    height: 140,
    radius,
    stroke: 0,
  };
}

function _getAttemptFits({
  index,
  outcome,
  container,
}: Readonly<{
  index: number;
  outcome: Input["attempts"][number]["outcome"];
  container: TextFitContainer;
}>): { label: TextFitHint; outcome: TextFitHint } {
  return {
    label: {
      slotId: `attempts.${index}.label`,
      fieldPath: ["attempts", index, "label"],
      container,
    },
    outcome: {
      slotId: `attempts.${index}.outcome`,
      fieldPath: ["outcomeLabels", outcome],
      container,
    },
  };
}
/** External attempt copy never widens the quantitative waiting intervals. */
export function BackoffLabel({
  input,
  index,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const attempt = input.attempts[index];
  const container = _createAttemptPanel({
    index,
    radius: scales.corner(tokens.corner.label),
  });
  const { label, outcome } = _getAttemptFits({
    index,
    outcome: attempt.outcome,
    container,
  });
  const slotX = container.left;
  const isFinal = index === input.attempts.length - 1;
  return (
    <g>
      <rect
        data-attempt-label-slot={index}
        x={slotX}
        y={container.top}
        width={container.width}
        height={container.height}
        rx={container.radius}
        fill={tokens.color.surface}
      />
      {input.showAttemptLabels ? (
        <SlotText text={attempt.label} slotX={slotX} y={440} fit={label} />
      ) : undefined}
      <SlotText
        fit={outcome}
        text={input.outcomeLabels[attempt.outcome]}
        slotX={slotX}
        y={510}
        color={isFinal ? accent : tokens.color.textMuted}
      />
    </g>
  );
}
