import type { LiteralUnderline } from "../../../textMetrics/literalDataText/getLiteralUnderlinesFromRun";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  highlight: string;
  role: ResolvedTypeStyle;
  underlines: readonly LiteralUnderline[];
};

/** Paints post-table literal underline rects for GenericLiteralDataText. */
export function GenericLiteralDataUnderlines({
  x,
  y,
  highlight,
  role,
  underlines,
}: Readonly<Props>): ReactNode {
  return (
    <g
      aria-hidden="true"
      fill={highlight}
      fillOpacity={role.alpha < 1 ? role.alpha : undefined}
    >
      {underlines.map(({ start, bounds }, index) => {
        return (
          <rect
            key={`${start}:${index}`}
            data-literal-underline=""
            x={x + bounds.xMin}
            y={y + bounds.yMin}
            width={bounds.width}
            height={bounds.height}
          />
        );
      })}
    </g>
  );
}
