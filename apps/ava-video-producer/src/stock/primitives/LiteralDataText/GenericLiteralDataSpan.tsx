import type { TextPresentationSpan } from "../../../textMetrics/theme/getTextPresentationFromRun";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  x: number;
  y: number;
  highlight: string;
  role: ResolvedTypeStyle;
  span: TextPresentationSpan;
};

/** Paints one measured literal tspan for GenericLiteralDataGlyphs. */
export function GenericLiteralDataSpan({
  value,
  x,
  y,
  highlight,
  role,
  span,
}: Readonly<Props>): ReactNode {
  const isWhitespace = /\s/u.test(value.slice(span.start, span.end));
  return (
    <tspan
      x={x + span.x}
      y={y + span.y}
      fontFamily={span.fontFamily}
      fontWeight={span.fontWeight}
      letterSpacing={span.letterSpacing}
      fill={isWhitespace ? highlight : undefined}
      stroke={isWhitespace && role.strokeWidth ? highlight : undefined}
    >
      {span.text}
    </tspan>
  );
}
