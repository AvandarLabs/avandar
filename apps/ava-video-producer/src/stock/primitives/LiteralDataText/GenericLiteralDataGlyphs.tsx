import { GenericLiteralDataSpan } from "./GenericLiteralDataSpan";
import type { TextPresentation } from "../../../textMetrics/theme/getTextPresentationFromRun";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { ReactNode } from "react";

type Props = {
  value: string;
  x: number;
  y: number;
  color?: string;
  highlight: string;
  role: ResolvedTypeStyle;
  slotId?: string;
  presentation: TextPresentation;
};

/** Paints measured literal text spans for GenericLiteralDataText. */
export function GenericLiteralDataGlyphs({
  value,
  x,
  y,
  color,
  highlight,
  role,
  slotId,
  presentation,
}: Readonly<Props>): ReactNode {
  return (
    <text
      style={presentation.attributes}
      aria-label={value}
      data-literal-value={value}
      data-text-slot={slotId}
      xmlSpace="preserve"
      fill={color ?? role.color}
      fillOpacity={role.alpha < 1 ? role.alpha : undefined}
      stroke={role.strokeWidth ? (color ?? role.color) : undefined}
      strokeWidth={role.strokeWidth}
      paintOrder={role.strokeWidth ? "stroke" : undefined}
    >
      {presentation.profile === "generic"
        ? presentation.spans.map((span) => {
            return (
              <GenericLiteralDataSpan
                key={`${span.start}:${span.end}:${span.x}`}
                value={value}
                x={x}
                y={y}
                highlight={highlight}
                role={role}
                span={span}
              />
            );
          })
        : null}
    </text>
  );
}
