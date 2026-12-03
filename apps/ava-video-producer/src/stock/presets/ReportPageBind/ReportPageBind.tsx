import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DestinationTray } from "./DestinationTray";
import { getReportPageBindTextSlots } from "./getReportPageBindTextSlots/getReportPageBindTextSlots";
import { ReportHeader } from "./ReportHeader/ReportHeader";
import { ReportPage } from "./ReportPage/ReportPage";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ReportPageBind.schema";
import type { ReactNode } from "react";
/**
 * Complete report binding props. The shared renderer owns the loop envelope.
 */
export type Props = GraphicProps & { input: Input };
/** Bind every ordered source section into an authored report at its tray. */
export function ReportPageBind({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  return (
    <StockTextSlotsContext.Provider
      value={getReportPageBindTextSlots({ input, theme })}
    >
      <g>
        <ReportHeader input={input} frame={frame} accent={accent} />
        {input.sections.map((section, index) => {
          return (
            <ReportPage
              key={section.id}
              section={section}
              index={index}
              frame={frame}
              input={input}
              accent={accent}
            />
          );
        })}
        <DestinationTray
          label={input.destinationLabel}
          frame={frame}
          accent={accent}
        />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
