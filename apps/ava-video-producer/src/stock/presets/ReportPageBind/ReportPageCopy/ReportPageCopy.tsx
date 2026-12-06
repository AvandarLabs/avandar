import { ReportPageNumber } from "./ReportPageNumber";
import { ReportSectionLabel } from "./ReportSectionLabel";
import { useReportPageCopyPresentation } from "./useReportPageCopyPresentation";
import type { Input } from "../ReportPageBind.schema.ts";
import type { ReactNode } from "react";

type Props = {
  section: Input["sections"][number];
  index: number;
  offset: { x: number; y: number };
  showPageNumbers: boolean;
  margins: number;
  fitMargins: number;
  accent: string;
};
/** The section remains readable and its page number follows source order. */
export function ReportPageCopy(props: Readonly<Props>): ReactNode {
  const presentation = useReportPageCopyPresentation(props);

  return (
    <g>
      {presentation.labels.map(({ field, ...label }) => {
        return (
          <ReportSectionLabel
            key={`${label.y}:${label.anchor ?? "start"}`}
            {...label}
            fieldPath={["sections", props.index, field]}
            offset={props.offset}
            fitMargins={props.fitMargins}
          />
        );
      })}
      {props.showPageNumbers ? <ReportPageNumber {...props} /> : undefined}
    </g>
  );
}
