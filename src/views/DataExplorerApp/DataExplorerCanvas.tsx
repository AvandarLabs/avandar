import { Box, LoadingOverlay } from "@mantine/core";
import { NuxAnchors } from "@/components/Nux/NuxAnchors/NuxAnchors";
import { VisualizationContainer } from "@/components/VisualizationContainer/VisualizationContainer";
import { ColumnCodesContext } from "@/lib/ui/viz/DataGridColumnTitle/ColumnCodesContext";
import css from "@/views/DataExplorerApp/DataExplorerApp.module.css";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { useCategorySplitChartInput } from "@/components/VisualizationContainer/useCategorySplitChartInput/useCategorySplitChartInput";
import type { useExplorerColumnCodes } from "@/views/DataExplorerApp/useExplorerColumnCodes/useExplorerColumnCodes";
import type { ReactNode, RefObject } from "react";

type Props = {
  chartRef: RefObject<HTMLDivElement | null>;
  isLoadingResults: boolean;
  columnCodes: ReturnType<typeof useExplorerColumnCodes>;
  rawColumns: readonly QueryResult.Column[] | undefined;
  chartInput: ReturnType<typeof useCategorySplitChartInput>;

  /**
   * Opens the Visualizations drawer tab from an incomplete-chart empty state.
   */
  onOpenVizSettings?: () => void;
};

/** Main visualization surface inside DataExplorerApp. */
export function DataExplorerCanvas({
  chartRef,
  isLoadingResults,
  columnCodes,
  rawColumns,
  chartInput,
  onOpenVizSettings,
}: Props): ReactNode {
  return (
    <Box
      ref={chartRef}
      flex={1}
      pos="relative"
      w="100%"
      mih={0}
      bg="white"
      {...NuxAnchors.props(NuxAnchors.ids.explorerCanvas)}
    >
      <div
        {...NuxAnchors.props(NuxAnchors.ids.explorerCanvasTooltip)}
        className={css.canvasTooltipAnchor}
        aria-hidden
      />
      <LoadingOverlay visible={isLoadingResults} zIndex={99} />
      <ColumnCodesContext.Provider value={columnCodes}>
        <VisualizationContainer
          rawColumns={rawColumns}
          columns={chartInput.columns}
          data={chartInput.data}
          dateColumns={chartInput.dateColumns}
          vizConfig={chartInput.vizConfig}
          onOpenVizSettings={onOpenVizSettings}
        />
      </ColumnCodesContext.Provider>
    </Box>
  );
}
