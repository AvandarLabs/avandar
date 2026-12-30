import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReportLayout } from "./reportScene/getReportLayoutFromInput";
import type { ReportScene } from "./reportScene/getReportSceneFromLayout";
import type { ReactNode } from "react";

type Props = { layout: ReportLayout; scene: ReportScene };
/** The open frame below the header that the loose excerpts are bound into. */
export function ReportScaffold({ layout, scene }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  if (scene.scaffoldOpacity === 0) {
    return null;
  }
  const { x, paperWidth } = scene.header;
  const top = layout.header.y + layout.header.height;
  const bottom = layout.header.y + layout.reportHeight;
  return (
    <g data-report-scaffold="open" opacity={scene.scaffoldOpacity}>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${x} ${top}V${bottom}H${x + paperWidth}V${top}`,
        }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.line}
        strokeWidth={scales.stroke(tokens.stroke.hairline)}
        strokeDasharray={tokens.dash.placeholder.join(" ")}
      />
    </g>
  );
}
