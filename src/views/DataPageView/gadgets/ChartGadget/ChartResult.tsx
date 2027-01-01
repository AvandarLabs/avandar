import { Box, Stack } from "@mantine/core";
import { useLayoutEffect, useRef, useState } from "react";
import { ResponsiveContainer } from "recharts";
import { VIZ_RENDER_LIMITS } from "$/config/GlobalVizConfig";
import { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";
import { getDateColumns } from "@/components/VisualizationContainer/getDateColumns";
import { useCategorySplitChartInput } from "@/components/VisualizationContainer/useCategorySplitChartInput/useCategorySplitChartInput";
import { VisualizationContainer } from "@/components/VisualizationContainer/VisualizationContainer";
import { bindChartColumns } from "@/views/DataPageView/gadgets/ChartGadget/bindChartColumns/bindChartColumns";
import { ChartCutNote } from "@/views/DataPageView/gadgets/ChartGadget/ChartCutNote";
import { cutToTopGroups } from "@/views/DataPageView/gadgets/ChartGadget/cutToTopGroups/cutToTopGroups";
import { getResultPeriodFromRows } from "@/views/DataPageView/gadgets/ChartGadget/getResultPeriodFromRows/getResultPeriodFromRows";
import { ChartResultPeriod } from "./ChartResultPeriod/ChartResultPeriod";
import { getPeriodField } from "./getPeriodField/getPeriodField";
import type { AppliedFilter } from "$/models/DataPage/filters/AppliedFilter.types";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { ReactNode } from "react";

type ChartResultProps = Readonly<{
  blockId: string;
  settings: ChartGadgetSettings;
  result: QueryResult.T;

  /** The filters that narrowed `result`. */
  filters?: readonly AppliedFilter[];
}>;

type LimitPivotGroupsOptions = {
  count: number | undefined;
  groupColumn: string | undefined;
  limit: number | undefined;
  candidate: ReturnType<typeof cutToTopGroups>;
  inputLength: number;
};

function _limitPivotGroups({
  count,
  groupColumn,
  limit,
  candidate,
  inputLength,
}: LimitPivotGroupsOptions): {
  finalCount: number | undefined;
  oversizedFirstGroup: boolean;
} {
  if (
    count === undefined ||
    groupColumn === undefined ||
    limit === undefined ||
    inputLength <= limit
  ) {
    return { finalCount: count, oversizedFirstGroup: false };
  }
  const sizes = new Map<unknown, number>();
  candidate.rows.forEach((row) => {
    const group = row[groupColumn];
    sizes.set(group, (sizes.get(group) ?? 0) + 1);
  });
  let rowCount = 0;
  const overLimit = [...sizes.values()].findIndex((size) => {
    rowCount += size;
    return rowCount > limit;
  });
  const groupCount = overLimit < 0 ? sizes.size : overLimit;
  return {
    finalCount: groupCount || 1,
    oversizedFirstGroup: groupCount === 0,
  };
}

function _getChartCutPlan({
  settings,
  result,
  vizType,
}: Pick<ChartResultProps, "settings" | "result"> & {
  vizType: ReturnType<typeof bindChartColumns>["vizConfig"]["vizType"];
}) {
  const groupColumn = settings.query.form
    ? DataQuestion.getResultColumnNames(settings.query.form).group
    : undefined;
  const dateColumns = getDateColumns(result.columns, result.data);
  const form = settings.query.form;
  const ranked = form?.order === "largest" || form?.order === "smallest";
  const isDateGroup =
    form?.by?.every !== undefined ||
    (groupColumn !== undefined && dateColumns.has(groupColumn));
  const limit =
    vizType === "plugin" ? undefined : VIZ_RENDER_LIMITS[vizType]?.max;
  const requested = ranked && !isDateGroup ? settings.topGroups : undefined;
  const numTopGroups =
    requested === undefined
      ? undefined
      : Math.min(requested, limit ?? requested);
  return { groupColumn, dateColumns, limit, numTopGroups };
}

function useChartResult({ blockId, settings, result }: ChartResultProps) {
  const bound = bindChartColumns({
    blockId,
    settings,
    columns: result.columns,
  });
  const { groupColumn, dateColumns, limit, numTopGroups } = _getChartCutPlan({
    settings,
    result,
    vizType: bound.vizConfig.vizType,
  });
  const cutTo = (count: number | undefined) => {
    return cutToTopGroups({ rows: result.data, groupColumn, count });
  };
  const candidate = cutTo(numTopGroups);
  const candidateInput = useCategorySplitChartInput({
    columns: bound.columns,
    data: [...candidate.rows],
    dateColumns,
    vizConfig: bound.vizConfig,
  });
  const { finalCount, oversizedFirstGroup } = _limitPivotGroups({
    count: numTopGroups,
    groupColumn,
    limit,
    candidate,
    inputLength: candidateInput.data.length,
  });
  const cut = finalCount === numTopGroups ? candidate : cutTo(finalCount);
  const period = getResultPeriodFromRows({ rows: result.data, dateColumns });
  const periodField = getPeriodField({
    form: settings.query.form,
    dateColumns,
  });
  const input = useCategorySplitChartInput({
    columns: bound.columns,
    data: [...cut.rows],
    dateColumns,
    vizConfig: bound.vizConfig,
  });
  return { input, cut, period, periodField, oversizedFirstGroup };
}

/** Draws a loaded result for ChartGadgetWidget. */
export function ChartResult({
  blockId,
  settings,
  result,
  filters = [],
}: ChartResultProps): ReactNode {
  const { input, cut, period, periodField, oversizedFirstGroup } =
    useChartResult({ blockId, settings, result });
  const isPlot =
    input.vizConfig.vizType !== "table" && input.vizConfig.vizType !== "plugin";
  const plotArea = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(function measurePlotArea() {
    const element = plotArea.current;
    if (!isPlot || !element) {
      return undefined;
    }
    const applySize = (
      bounds: Readonly<Pick<DOMRect, "width" | "height">>,
    ): void => {
      const width = Math.round(bounds.width);
      const height = Math.round(bounds.height);
      // The editor keeps its plot mounted while a preview hides its layout.
      if (width > 0 && height > 0) {
        setSize((previous) => {
          return previous.width === width && previous.height === height
            ? previous
            : { width, height };
        });
      }
    };
    applySize(element.getBoundingClientRect());
    const observer = new ResizeObserver(([entry]) => {
      if (entry) {
        applySize(entry.contentRect);
      }
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [isPlot]);
  const visualization = (
    <VisualizationContainer
      columns={input.columns}
      rawColumns={result.columns}
      data={input.data}
      dateColumns={input.dateColumns}
      vizConfig={input.vizConfig}
    />
  );
  return (
    <Stack h="100%" gap="xs">
      <ChartResultPeriod {...{ period, periodField, filters }} />
      <Box ref={plotArea} flex={1} mih={0}>
        {isPlot ? (
          <ResponsiveContainer width={size.width} height={size.height}>
            {visualization}
          </ResponsiveContainer>
        ) : (
          visualization
        )}
      </Box>
      {oversizedFirstGroup ? null : (
        <ChartCutNote shown={cut.shown} total={cut.total} />
      )}
    </Stack>
  );
}
