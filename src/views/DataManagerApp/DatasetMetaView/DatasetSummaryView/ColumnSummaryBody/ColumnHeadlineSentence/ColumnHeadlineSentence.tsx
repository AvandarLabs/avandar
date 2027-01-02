import { Trans } from "@lingui/react/macro";
import { ColumnTextHeadline } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/ColumnSummaryBody/ColumnTextHeadline";
import { SummaryTag } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/SummaryTag";
import type { ColumnSummary } from "@/clients/datasets/DatasetQueryClient";
import type { ReactNode } from "react";

type Props = {
  summary: ColumnSummary;
  totalRows: number;
};

function _formatHeadlineNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return "–";
  }
  if (Math.abs(value) >= 10_000) {
    return value.toLocaleString(undefined, { maximumFractionDigits: 0 });
  }
  if (Number.isInteger(value)) {
    return value.toString();
  }
  return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

/**
 * Single-sentence summary rendered above the column visual inside
 * `ColumnSummaryBody`.
 */
export function ColumnHeadlineSentence({
  summary,
  totalRows,
}: Readonly<Props>): ReactNode {
  if (summary.type === "number") {
    const numericLow = _formatHeadlineNumber(summary.minValue);
    const numericHigh = _formatHeadlineNumber(summary.maxValue);
    const avg = _formatHeadlineNumber(summary.averageValue);
    const stdDev = _formatHeadlineNumber(summary.stdDev);
    return (
      <Trans>
        Ranges from <SummaryTag>{numericLow}</SummaryTag> to{" "}
        <SummaryTag>{numericHigh}</SummaryTag>, averaging{" "}
        <SummaryTag>{avg}</SummaryTag>
        {Number.isFinite(summary.stdDev) ? (
          <>
            {" "}
            <Trans>
              with a standard deviation of{" "}
              <SummaryTag>{stdDev}</SummaryTag>.
            </Trans>
          </>
        ) : (
          "."
        )}
      </Trans>
    );
  }

  if (summary.type === "date") {
    return (
      <Trans>
        Covers <SummaryTag>{summary.datasetCoverage}</SummaryTag>, from{" "}
        <SummaryTag>{summary.oldestDate || "earliest"}</SummaryTag> through{" "}
        <SummaryTag>{summary.mostRecentDate || "latest"}</SummaryTag>.
      </Trans>
    );
  }

  return <ColumnTextHeadline summary={summary} totalRows={totalRows} />;
}
