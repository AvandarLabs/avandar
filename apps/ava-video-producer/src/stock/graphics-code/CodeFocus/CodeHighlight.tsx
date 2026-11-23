import { getCodeFocusLineLayout } from "../../presets/CodeFocus/getCodeFocusTextSlots";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = Readonly<{
  line: number;
  accent: string;
}>;
/** The tinted band and accent marker behind the focused line. */
export function CodeHighlight({ line, accent }: Props): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "CodeFocus",
    props: {},
  });
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const highlight = getCodeFocusLineLayout({
    codeTokens: [],
    index: line,
    theme: GraphicThemeHooks.useGraphicTheme(),
  }).highlight;
  return (
    <>
      <StockRect
        x={highlight.x}
        y={highlight.y}
        width={highlight.width}
        height={highlight.height}
        rx={shapes.corner(style.highlightRadius)}
        fill={accent}
        fillOpacity={shapes.wash(style.highlightAlpha)}
      />
      <StockRect
        x={highlight.x}
        y={highlight.y}
        width={style.markerWidth}
        height={highlight.height}
        rx={shapes.corner(style.markerWidth / 2)}
        fill={accent}
      />
    </>
  );
}
