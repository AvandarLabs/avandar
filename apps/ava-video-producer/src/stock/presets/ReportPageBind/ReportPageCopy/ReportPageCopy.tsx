import { ReportBoundLabel } from "../ReportBoundLabel";
import { ReportPageNumber } from "./ReportPageNumber";
import { useReportPageCopyPresentation } from "./useReportPageCopyPresentation";
import type { Input } from "../ReportPageBind.schema.ts";
import type { ReactNode } from "react";

type Props = {
  section: Input["sections"][number];
  index: number;
  showPageNumbers: boolean;
  margins: number;
  accent: string;
};
/** The section remains readable and its page number follows source order. */
export function ReportPageCopy(props: Readonly<Props>): ReactNode {
  const presentation = useReportPageCopyPresentation(props);

  return (
    <g>
      {presentation.labels.map((label) => {
        return (
          <ReportBoundLabel
            key={label.slotId}
            slotId={label.slotId}
            x={label.x}
            y={label.y}
            fontSize={label.fontSize}
            color={label.color}
          />
        );
      })}
      {props.showPageNumbers ? (
        <ReportPageNumber
          index={props.index}
          margins={props.margins}
          accent={props.accent}
        />
      ) : undefined}
    </g>
  );
}
