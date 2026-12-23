import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { REPORT_COPY } from "../reportScene/reportScene.constants";
import { ReportText } from "../ReportText";
import { ContactEdge } from "./ContactEdge";
import type { ReportLayout } from "../reportScene/getReportLayoutFromInput";
import type { ReactNode } from "react";

type Props = {
  label: string;
  layout: ReportLayout;
  opacity: number;
  contactOpacity: number;
  accent: string;
};
/**
 * The tray's front face. It covers the empty strip at the foot of the last
 * page, names the destination below that strip, and lights its edge as the
 * report touches down.
 */
export function TrayLip({
  label,
  layout,
  opacity,
  contactOpacity,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { left, right, lipTop, bottom, labelBaseline, labelBox } = layout.tray;
  return (
    <g opacity={opacity}>
      <g data-destination="tray">
        <SketchedShape
          shape={{
            kind: "path",
            d: `M${left} ${lipTop}V${bottom}H${right}V${lipTop}Z`,
          }}
          profile={tokens.sketch.shape}
          fill={tokens.color.elevated}
          stroke={tokens.color.line}
          strokeWidth={scales.stroke(tokens.stroke.default)}
        />
        <ReportText
          {...REPORT_COPY.destination}
          text={label}
          fieldPath={["destinationLabel"]}
          x={(left + right) / 2}
          y={labelBaseline}
          anchor="middle"
          color={accent}
          lineHeight={layout.lineHeight}
          paper={{
            left: labelBox.x,
            top: labelBox.y,
            width: labelBox.width,
            height: labelBox.height,
            radius: 0,
          }}
        />
      </g>
      <ContactEdge layout={layout} opacity={contactOpacity} accent={accent} />
    </g>
  );
}
