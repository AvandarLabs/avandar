import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = { box: StockTextRectangle; opacity: number };
/** The open frame below the header that the loose excerpts are bound into. */
export function ReportScaffold({ box, opacity }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  if (opacity === 0) {
    return null;
  }
  const { x, y, width, height } = box;
  return (
    <g data-report-scaffold="open" opacity={opacity}>
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${x} ${y}V${y + height}H${x + width}V${y}`,
        }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={tokens.color.line}
        strokeWidth={scales.stroke(tokens.stroke.hairline)}
        strokeDasharray={tokens.dash.placeholder.join(" ")}
      />
    </g>
  );
}
