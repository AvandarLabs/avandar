import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReportTrayLayout } from "../reportScene/getReportLayoutFromInput";
import type { ReactNode } from "react";

type Props = { tray: ReportTrayLayout; opacity: number };
/** The tray's dark opening, painted behind the report that lands in it. */
export function TrayMouth({ tray, opacity }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { left, right, mouthTop, lipTop } = tray;
  const depth = lipTop - mouthTop;
  return (
    <g data-tray-mouth="open" opacity={opacity}>
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${left} ${lipTop}L${left + depth} ${mouthTop}H${right - depth}L${right} ${lipTop}Z`,
        }}
        profile={tokens.sketch.shape}
        fill={tokens.color.ground}
        stroke={tokens.color.line}
        strokeWidth={scales.stroke(tokens.stroke.default)}
      />
    </g>
  );
}
