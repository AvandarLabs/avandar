import { Trans } from "@lingui/react/macro";
import { Skeleton, Stack, Text } from "@mantine/core";
import { DatasetQueryClient } from "@/clients/datasets/DatasetQueryClient";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { ColumnHeadlineSentence } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/ColumnSummaryBody/ColumnHeadlineSentence/ColumnHeadlineSentence";
import { ColumnSummaryCounts } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/ColumnSummaryBody/ColumnSummaryCounts";
import { ColumnTypeVisual } from "@/views/DataManagerApp/DatasetMetaView/DatasetSummaryView/ColumnSummaryBody/ColumnTypeVisual";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ColumnSummary } from "@/clients/datasets/DatasetQueryClient";
import type { ReactNode } from "react";

type Props = {
  datasetId: Dataset.Id;
  columnName: string;
  dataType: string;
  totalRows: number;
};

const SUMMARY_QUERY_OPTIONS = {
  staleTime: Infinity,
  refetchOnMount: false,
  refetchOnWindowFocus: false,
  retry: false,
} as const;

function useColumnSummary(props: Readonly<Props>) {
  const workspace = useCurrentWorkspace();
  return DatasetQueryClient.useGetColumnSummary({
    datasetId: props.datasetId,
    workspaceId: workspace.id,
    columnName: props.columnName,
    dataType: props.dataType,
    useQueryOptions: SUMMARY_QUERY_OPTIONS,
  });
}

/**
 * Fetches the single-column summary on demand (one batch of small SQL
 * queries: distinct count, missing count, most common value(s), and the
 * type-specific stats) and renders the type-appropriate visualisation
 * below it.
 *
 * Three parts, in order of how much a reader needs them: the counts, one
 * sentence characterising the column, then the visual. The visualisations
 * live in three siblings (TextColumnSummary, NumberColumnSummary,
 * DateColumnSummary) so the per-type rendering stays focused.
 */
export function ColumnSummaryBody(props: Props): ReactNode {
  const { dataType, totalRows } = props;
  const [summary, isLoading, query] = useColumnSummary(props);

  if (isLoading) {
    return (
      <Stack gap="sm">
        <Skeleton height={14} width="45%" />
        <Skeleton height={48} radius="sm" />
      </Stack>
    );
  }
  if (query.isError || !summary) {
    return (
      <Text size="sm" c="dimmed" fs="italic">
        <Trans>
          Could not summarize this column. The query may have failed for an
          unsupported value or a malformed cell.
        </Trans>
      </Text>
    );
  }
  const missingShare = totalRows > 0 ? summary.emptyValuesCount / totalRows : 0;

  return (
    <Stack gap="sm">
      <ColumnSummaryCounts
        distinctValuesCount={summary.distinctValuesCount}
        missingShare={missingShare}
      />
      <Text size="sm" c="neutral.7" lh={1.55}>
        <ColumnHeadlineSentence summary={summary} totalRows={totalRows} />
      </Text>
      <ColumnTypeVisual
        summary={summary}
        totalRows={totalRows}
        dataType={dataType}
      />
    </Stack>
  );
}

export type { ColumnSummary };
