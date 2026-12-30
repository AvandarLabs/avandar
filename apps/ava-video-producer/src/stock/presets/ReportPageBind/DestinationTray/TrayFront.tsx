import { REPORT_COPY } from "../reportScene/reportScene.constants";
import { ReportText } from "../ReportText";
import { TrayFace } from "./TrayFace";
import type { ReportLayout } from "../reportScene/getReportLayoutFromInput";
import type { ReactNode } from "react";

type Props = {
  label: string;
  layout: ReportLayout;
  opacity: number;
  accent: string;
};
/** The tray's front, which names the destination. No page ever reaches it. */
export function TrayFront({
  label,
  layout,
  opacity,
  accent,
}: Readonly<Props>): ReactNode {
  const { left, right, frontTop, bottom, labelBaseline } = layout.tray;
  return (
    <g data-destination="tray" opacity={opacity}>
      <TrayFace left={left} right={right} top={frontTop} bottom={bottom} />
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
          left,
          top: frontTop,
          width: right - left,
          height: bottom - frontTop,
          radius: 0,
        }}
      />
    </g>
  );
}
