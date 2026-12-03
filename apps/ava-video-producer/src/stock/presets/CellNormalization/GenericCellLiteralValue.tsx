import { getTextRunFromText } from "../../../textMetrics/getTextRunFromText";
import { getTextPresentationFromRun } from "../../../textMetrics/theme/getTextPresentationFromRun";
import type {
  TextRun,
  TextStyle,
} from "../../../textMetrics/textMetrics.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slot: SingleLineTextSlot;
  value: string;
  x: number;
  y: number;
  style: Readonly<TextStyle>;
  preflightRun: Readonly<TextRun> | undefined;
  color?: string;
  opacity: number;
  letterSpacing: number;
};

function _getFrameRun(
  slot: SingleLineTextSlot,
  style: Readonly<TextStyle>,
  preflightRun: Readonly<TextRun> | undefined,
  letterSpacing: number,
): { style: TextStyle; run: TextRun | undefined } {
  if (Math.abs(letterSpacing - style.tracking) < 1e-9) {
    return { style: { ...style }, run: preflightRun };
  }
  const frameStyle: TextStyle = { ...style, tracking: letterSpacing };
  const measured = getTextRunFromText({ text: slot.text, style: frameStyle });
  if (!measured.ok) {
    throw new Error(
      `Invalid cell literal run ${slot.slotId}: ${JSON.stringify(measured.issues)}`,
    );
  }
  return { style: frameStyle, run: measured.value };
}

/**
 * Paints checked generic literal cell text spans for `CellLiteralValue` while
 * preserving the raw authored `aria-label` and frame tracking.
 */
export function GenericCellLiteralValue({
  slot,
  value,
  x,
  y,
  style,
  preflightRun,
  color,
  opacity,
  letterSpacing,
}: Readonly<Props>): ReactNode {
  const frameRun = _getFrameRun(slot, style, preflightRun, letterSpacing);
  const presentation = getTextPresentationFromRun({
    style: frameRun.style,
    run: frameRun.run,
  });
  return (
    <text
      style={presentation.attributes}
      aria-label={value}
      data-text-slot={slot.slotId}
      xmlSpace="preserve"
      textAnchor="start"
      fill={color ?? slot.role.color}
      opacity={opacity}
    >
      {presentation.profile === "generic"
        ? presentation.spans.map((span, spanIndex) => {
            return (
              <tspan
                key={`${span.start}:${spanIndex}`}
                x={x + span.x}
                y={y + span.y}
                fontFamily={span.fontFamily}
                fontWeight={span.fontWeight}
                letterSpacing={span.letterSpacing}
              >
                {span.text}
              </tspan>
            );
          })
        : null}
    </text>
  );
}
