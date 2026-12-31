import { Paper } from "@avandar/ui";
import { Trans } from "@lingui/react/macro";
import { Box, LoadingOverlay, Stack, Text } from "@mantine/core";
import { VisualizationContainer } from "@/components/VisualizationContainer/VisualizationContainer";
import { DataVizLocalFilters } from "@/views/DashboardApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizLocalFilters/DataVizLocalFilters";
import { QueryResultsError } from "@/views/DataExplorerApp/QueryResultsError/QueryResultsError";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type {
  DataVizFilterProps,
  useLocalFilterState,
} from "@/views/DashboardApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/useLocalFilterState";
import type { UnknownDataFrame } from "@avandar/utils";
import type { ReactElement } from "react";

type Props = {
  /**
   * The block's Puck id, rendered as `data-tile-id` so a link to the tile can
   * scroll to it. Absent when the chart is rendered outside a dashboard.
   */
  tileId?: string;
  prompt: string;
  rawSql: string;
  isLoading: boolean;
  columns: readonly QueryResult.ColumnWithId[];
  rawColumns?: readonly QueryResult.Column[];
  data: UnknownDataFrame;
  dateColumns: ReadonlySet<string>;
  displayVizConfig: AvaVizConfig.T;
  filterProps: DataVizFilterProps;
  localFilterState: ReturnType<typeof useLocalFilterState>;
  /** Set when the block's query failed, so the block says so rather than
   * rendering an empty chart that reads like "no matching rows". */
  queryErrorMessage: string | undefined;
};

function _buildEmptyMessage({
  prompt,
  rawSql,
}: {
  prompt: string;
  rawSql: string;
}): ReactElement | undefined {
  if (prompt.length === 0) {
    return (
      <Trans>
        Add a prompt and generate SQL to configure this visualization.
      </Trans>
    );
  }
  if (rawSql.trim().length === 0) {
    return <Trans>Run a query to see results.</Trans>;
  }
  return undefined;
}

/** The card that explains why the block has no chart yet. */
function _renderEmptyState({
  tileId,
  message,
}: {
  tileId: Props["tileId"];
  message: ReactElement;
}): ReactElement {
  return (
    <Paper withBorder p="md" data-tile-id={tileId}>
      <Text c="dimmed" fz="sm">
        {message}
      </Text>
    </Paper>
  );
}

/**
 * The block's chart, or the reason there is nothing to chart yet.
 *
 * A missing prompt and an unrun query are different states and get different
 * copy, because the fix differs: write a prompt, or run what you wrote.
 */
export function DataVizContent(props: Readonly<Props>): ReactElement {
  const emptyMessage = _buildEmptyMessage({
    prompt: props.prompt,
    rawSql: props.rawSql,
  });

  if (emptyMessage !== undefined) {
    return _renderEmptyState({ tileId: props.tileId, message: emptyMessage });
  }

  const isTable = props.displayVizConfig.vizType === "table";

  return (
    <Paper
      data-tile-id={props.tileId}
      withBorder
      p="lg"
      radius="md"
      style={{
        boxShadow: "0 1px 2px rgba(15, 23, 42, 0.04)",
        backgroundColor: "var(--mantine-color-white)",
      }}
    >
      <Stack gap="sm">
        <QueryResultsError
          message={props.queryErrorMessage}
          sql={props.rawSql}
        />
        <DataVizLocalFilters
          localFilters={props.filterProps.localFilters}
          state={props.localFilterState}
        />
        <Box pos="relative" w="100%" h={isTable ? undefined : 420}>
          <LoadingOverlay visible={props.isLoading} zIndex={10} />
          <VisualizationContainer
            rawColumns={props.rawColumns}
            columns={props.columns}
            data={props.data}
            dateColumns={props.dateColumns}
            vizConfig={props.displayVizConfig}
            fitDashboardRows={isTable}
          />
        </Box>
      </Stack>
    </Paper>
  );
}
