import { ContactEdge } from "./ContactEdge";
import { TrayFace } from "./TrayFace";
import type { ReportLayout } from "../reportScene/getReportLayoutFromInput";
import type { ReportScene } from "../reportScene/getReportSceneFromLayout";
import type { ReactNode } from "react";

type Props = {
  layout: ReportLayout;
  scene: ReportScene;
  accent: string;
};
/**
 * The edge that closes the tray as the report touches down. Until then a gap
 * shows below the report. From then on the lip covers the empty strip at the
 * foot of the last page, and its upper edge lights once.
 */
export function TrayLip({ layout, scene, accent }: Readonly<Props>): ReactNode {
  if (!scene.isLipClosed) {
    return null;
  }
  const { left, right, lipTop, frontTop } = layout.tray;
  return (
    <g data-tray-lip="closed">
      <TrayFace left={left} right={right} top={lipTop} bottom={frontTop} />
      <ContactEdge
        layout={layout}
        opacity={scene.contactOpacity}
        accent={accent}
      />
    </g>
  );
}
