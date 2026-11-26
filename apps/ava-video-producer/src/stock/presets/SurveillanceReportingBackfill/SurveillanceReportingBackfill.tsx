import { propEq } from "@avandar/utils";
import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BackfillChart } from "./BackfillChart";
import { getSurveillanceReportingBackfillTextSlots } from "./getSurveillanceReportingBackfillTextSlots/getSurveillanceReportingBackfillTextSlots";
import { ReportingTab } from "./ReportingTab";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SurveillanceReportingBackfill.schema";
import type { ReactNode } from "react";

/** Explicit authored scene props. */
export type Props = GraphicProps & { input: Input };

const HEADER_SLOT_IDS = [
  "copy.context",
  "copy.earlier",
  "copy.revised",
  "snapshots.0.label",
  "snapshots.1.label",
  "totals.earlier",
  "totals.revised",
  "copy.newReports",
  "copy.axis",
  "copy.unit",
] as const;

/**
 * SurveillanceReportingBackfill renders the supplied quantities and explicit
 * timeline.
 */
export function SurveillanceReportingBackfill({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = getSurveillanceReportingBackfillTextSlots({ input, theme });
  const earlier = input.records.filter(propEq("firstSnapshot", 0)).length;
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g data-earlier-total={earlier} data-revised-total={input.records.length}>
        <CheckedLabels slots={slots} ids={HEADER_SLOT_IDS} />
        <ReportingTab frame={frame} accent={accent} />
        <BackfillChart input={input} frame={frame} accent={accent} />
        {input.records.map((record, index) => {
          return (
            <CheckedLabels
              key={record.id}
              slots={slots}
              ids={[`records.${index}.key`, `records.${index}.label`]}
            />
          );
        })}
      </g>
    </StockTextSlotsContext.Provider>
  );
}
