import { getLiteralTextRunFromText } from "../../../textMetrics/literalDataText/getLiteralTextRunFromText";
import { getLiteralUnderlinesFromRun } from "../../../textMetrics/literalDataText/getLiteralUnderlinesFromRun";
import { getTextPresentationFromRun } from "../../../textMetrics/theme/getTextPresentationFromRun";
import { GenericLiteralDataGlyphs } from "./GenericLiteralDataGlyphs";
import { GenericLiteralDataUnderlines } from "./GenericLiteralDataUnderlines";
import type {
  TextRun,
  TextStyle,
} from "../../../textMetrics/textMetrics.types";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  x: number;
  y: number;
  color?: string;
  highlight: string;
  role: ResolvedTypeStyle;
  style: TextStyle;
  run?: TextRun;
  slotId?: string;
};

function _getMeasuredPresentation({
  value,
  style,
  run,
}: Pick<Props, "value" | "style" | "run">) {
  const measured = run
    ? { ok: true as const, value: run }
    : getLiteralTextRunFromText({ text: value, style });
  if (!measured.ok) {
    throw new Error(`Invalid literal data: ${JSON.stringify(measured.issues)}`);
  }
  const underlines = getLiteralUnderlinesFromRun(measured.value);
  if (!underlines.ok) {
    throw new Error(
      `Invalid literal underline: ${JSON.stringify(underlines.issues)}`,
    );
  }
  return {
    underlines: underlines.value,
    presentation: getTextPresentationFromRun({ style, run: measured.value }),
  };
}

/** Paints measured literal glyphs and post-table underline rectangles. */
export function GenericLiteralDataText({
  value,
  x,
  y,
  color,
  highlight,
  role,
  style,
  run,
  slotId,
}: Readonly<Props>): ReactNode {
  const { presentation, underlines } = _getMeasuredPresentation({
    value,
    style,
    run,
  });
  return (
    <g>
      <GenericLiteralDataGlyphs
        value={value}
        x={x}
        y={y}
        color={color}
        highlight={highlight}
        role={role}
        slotId={slotId}
        presentation={presentation}
      />
      <GenericLiteralDataUnderlines
        x={x}
        y={y}
        highlight={highlight}
        role={role}
        underlines={underlines}
      />
    </g>
  );
}
