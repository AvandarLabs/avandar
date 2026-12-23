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
 * report drops as a whole into its tray. The tray's opening is painted
 * behind the report and its lip in front.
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
        <ReportScaffold box={layout.scaffold} opacity={scene.scaffoldOpacity} />
        <ReportHeader
          reportTitle={input.reportTitle}
          byline={input.byline}
          formatLabel={input.formatLabel}
          layout={layout}
          opacity={scene.headerOpacity}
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
      <TrayLip
        label={input.destinationLabel}
        layout={layout}
        opacity={scene.trayOpacity}
        contactOpacity={scene.contactOpacity}
        accent={accent}
      />
    </g>
  );
}
