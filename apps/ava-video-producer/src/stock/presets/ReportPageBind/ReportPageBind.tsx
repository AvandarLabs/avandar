import { TrayFront } from "./DestinationTray/TrayFront";
import { TrayLip } from "./DestinationTray/TrayLip";
import { TrayMouth } from "./DestinationTray/TrayMouth";
import { ReportHeader } from "./ReportHeader/ReportHeader";
import { ReportPage } from "./ReportPage/ReportPage";
import { ReportScaffold } from "./ReportScaffold";
import { useReportScene } from "./useReportScene";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ReportPageBind.schema";
import type { ReactNode } from "react";
/**
 * Complete report binding props. The shared renderer owns the loop envelope.
 */
export type Props = GraphicProps & { input: Input };
/**
 * Loose excerpts gather under one header, become one bound report, and that
 * report drops as a whole into an open tray, which closes on it. The tray's
 * opening is painted behind the report, its front and lip before it.
 */
export function ReportPageBind({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { layout, scene } = useReportScene({ input, frame });
  return (
    <g>
      <TrayMouth tray={layout.tray} opacity={scene.trayOpacity} />
      <g data-report="bound" transform={`translate(0 ${scene.groupY})`}>
        <ReportScaffold layout={layout} scene={scene} />
        <ReportHeader
          input={input}
          layout={layout}
          pose={scene.header}
          accent={accent}
        />
        {input.sections.map((section, index) => {
          return (
            <ReportPage
              key={section.id}
              section={section}
              index={index}
              layout={layout}
              pose={scene.pages[index]}
              showPageNumbers={input.showPageNumbers}
              accent={accent}
            />
          );
        })}
      </g>
      <TrayFront
        label={input.destinationLabel}
        layout={layout}
        opacity={scene.trayOpacity}
        accent={accent}
      />
      <TrayLip layout={layout} scene={scene} accent={accent} />
    </g>
  );
}
