import { Trans, useLingui } from "@lingui/react/macro";
import { Box, Stack, Text } from "@mantine/core";
import { VIZ_RENDER_LIMITS } from "$/config/GlobalVizConfig";
import { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";
import { getDateColumns } from "@/components/VisualizationContainer/getDateColumns";
import { useCategorySplitChartInput } from "@/components/VisualizationContainer/useCategorySplitChartInput/useCategorySplitChartInput";
import { VisualizationContainer } from "@/components/VisualizationContainer/VisualizationContainer";
import { formatQueryResultDate } from "@/lib/ui/viz/formatQueryResultDate/formatQueryResultDate";
import { ChartCutNote } from "@/views/DataPageView/gadgets/ChartGadget/ChartCutNote";
import { bindChartColumns } from "@/views/DataPageView/gadgets/ChartGadget/bindChartColumns/bindChartColumns";
import { cutToTopGroups } from "@/views/DataPageView/gadgets/ChartGadget/cutToTopGroups/cutToTopGroups";
import { getResultPeriod } from "@/views/DataPageView/gadgets/ChartGadget/getResultPeriod/getResultPeriod";
import { useGadgetResult } from "@/views/DataPageView/gadgets/data/useGadgetResult/useGadgetResult";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { GadgetWidgetProps } from "@/views/DataPageView/gadgets/GadgetView.types";
import type { ReactNode } from "react";

function ChartResult({ blockId, settings, result }: Readonly<{ blockId: string; settings: ChartGadgetSettings; result: QueryResult.T }>): ReactNode {
  const { i18n } = useLingui();
  const bound = bindChartColumns({ blockId, settings, columns: result.columns });
  const groupColumn = settings.query.form ? DataQuestion.getResultColumnNames(settings.query.form).group : undefined;
  const dateColumns = getDateColumns(result.columns, result.data);
  const form = settings.query.form;
  const ranked = form?.order === "largest" || form?.order === "smallest";
  const isDateGroup = form?.by?.every !== undefined || (groupColumn !== undefined && dateColumns.has(groupColumn));
  const limit = bound.vizConfig.vizType === "plugin" ? undefined : VIZ_RENDER_LIMITS[bound.vizConfig.vizType]?.max;
  const requested = ranked && !isDateGroup ? settings.topGroups : undefined;
  const count = requested === undefined ? undefined : Math.min(requested, limit ?? requested);
  const candidate = cutToTopGroups({ rows: result.data, groupColumn, count });
  const candidateInput = useCategorySplitChartInput({ columns: bound.columns, data: [...candidate.rows], dateColumns, vizConfig: bound.vizConfig });
  let finalCount = count;
  let oversizedFirstGroup = false;
  if (count !== undefined && groupColumn !== undefined && limit !== undefined && candidateInput.splitColumnName === undefined && candidateInput.data.length > limit) {
    const sizes = new Map<unknown, number>();
    for (const row of candidate.rows) {
      const group = row[groupColumn];
      sizes.set(group, (sizes.get(group) ?? 0) + 1);
    }
    let rowCount = 0;
    let groupCount = 0;
    for (const size of sizes.values()) {
      if (rowCount + size > limit) break;
      rowCount += size;
      groupCount += 1;
    }
    oversizedFirstGroup = groupCount === 0;
    finalCount = oversizedFirstGroup ? 1 : groupCount;
  }
  const cut = finalCount === count ? candidate : cutToTopGroups({ rows: result.data, groupColumn, count: finalCount });
  const period = getResultPeriod(result.data, dateColumns);
  const input = useCategorySplitChartInput({ columns: bound.columns, data: [...cut.rows], dateColumns, vizConfig: bound.vizConfig });
  const formatter = new Intl.DateTimeFormat(i18n.locale, { dateStyle: "medium", timeZone: "UTC" });
  const first = period && formatter.format(new Date(`${formatQueryResultDate(period.first, { format: "YYYY-MM-DD" })}T00:00:00Z`));
  const last = period && formatter.format(new Date(`${formatQueryResultDate(period.last, { format: "YYYY-MM-DD" })}T00:00:00Z`));
  return (
    <Stack h="100%" gap="xs">
      {first && last ? <Text fz={13} c="dimmed">{first === last ? first : <Trans>{first} to {last}</Trans>}</Text> : null}
      <Box flex={1} mih={0}>
        <VisualizationContainer columns={input.columns} rawColumns={result.columns} data={input.data} dateColumns={input.dateColumns} vizConfig={input.vizConfig} />
      </Box>
      {oversizedFirstGroup ? null : <ChartCutNote shown={cut.shown} total={cut.total} />}
    </Stack>
  );
}

/** Draws the ready result shared with the gadget frame. */
export function ChartGadgetWidget({ block, settings, data, filters }: GadgetWidgetProps<ChartGadgetSettings>): ReactNode {
  const { load } = useGadgetResult({ block, data, filters, isReady: true });
  if (load?.status !== "ready" || load.result.type !== "rows") return null;
  return <ChartResult blockId={block.id} settings={settings} result={load.result.rows} />;
}
