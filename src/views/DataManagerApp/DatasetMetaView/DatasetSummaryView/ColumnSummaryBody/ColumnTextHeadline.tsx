import { Trans, useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { formatColumnShare } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/formatColumnShare";
import { SummaryTag } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/SummaryTag";
import type { ColumnSummary } from "@/clients/datasets/DatasetQueryClient";
import type { ReactNode } from "react";

type Props = {
  summary: ColumnSummary & { type: "text" };
  totalRows: number;
};

/**
 * One-sentence characterization for a text column inside
 * `ColumnHeadlineSentence`.
 */
export function ColumnTextHeadline({
  summary,
  totalRows,
}: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();
  const top = summary.mostCommonValue;
  if (totalRows <= 0 || top.count <= 0) {
    return (
      <Text size="sm" c="dimmed" fs="italic">
        <Trans>No values to summarize.</Trans>
      </Text>
    );
  }

  const share = top.count / totalRows;
  if (share >= 0.5) {
    return (
      <Trans>
        Heavily repeated:{" "}
        <SummaryTag>{top.value.slice(0, 1).join(", ")}</SummaryTag> appears in{" "}
        <SummaryTag>{formatColumnShare(share, i18n.locale)}</SummaryTag> of
        rows.
      </Trans>
    );
  }
  if (summary.distinctValuesCount >= Math.max(1, totalRows * 0.9)) {
    return (
      <Trans>
        Mostly unique:{" "}
        <SummaryTag>
          {summary.distinctValuesCount.toLocaleString(i18n.locale)}
        </SummaryTag>{" "}
        distinct values across{" "}
        <SummaryTag>{totalRows.toLocaleString(i18n.locale)}</SummaryTag> rows.
      </Trans>
    );
  }
  return (
    <Trans>
      The most common value is{" "}
      <SummaryTag>{top.value.slice(0, 2).join(", ")}</SummaryTag>, in{" "}
      <SummaryTag>{formatColumnShare(share, i18n.locale)}</SummaryTag> of rows.
    </Trans>
  );
}
