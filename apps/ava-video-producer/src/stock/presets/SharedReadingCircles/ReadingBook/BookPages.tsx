import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  bookId: string;
  /** Half the width of the book. */
  half: number;
  opening: number;
  pageTurn?: number;
};

/** The lines of a page stand between its edge and the number of the book. */
const LINES = { heights: [-8, 0, 8], inner: 15, inset: 6 };
const PAGE = { reach: 34, top: -14, raised: -21, bottom: 20, edge: 14 };

/** The printed lines of an open book, and the page that is being turned. */
export function BookPages({
  accent,
  bookId,
  half,
  opening,
  pageTurn,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = Math.min(useCappedStroke("hairline"), 1.5);
  const line = { profile: sketch.shape, stroke: accent, strokeWidth };
  const outer = Math.max(LINES.inner, half - LINES.inset);
  return (
    <>
      <g opacity={opening}>
        {LINES.heights.flatMap((y) => {
          return [-1, 1].map((side) => {
            const d = `M${side * LINES.inner} ${y} H${side * outer}`;
            return (
              <SteadyShape key={d} shape={{ kind: "path", d }} {...line} />
            );
          });
        })}
      </g>
      {pageTurn === undefined ? undefined : (
        <g data-page-turn={bookId}>
          <SteadyShape
            shape={{
              kind: "path",
              d:
                `M0 ${PAGE.top} ` +
                `L${(1 - 2 * pageTurn) * PAGE.reach} ${PAGE.raised} ` +
                `V${PAGE.edge} L0 ${PAGE.bottom} Z`,
            }}
            {...{ ...line, fill: color.accentAlt }}
          />
        </g>
      )}
    </>
  );
}
