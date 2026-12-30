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
  const limit = bound.vizConfig.vizType === "plugin" ? undefined : VIZ_RENDER_LIMITS[bound.vizConfig.vizType]?.max;
  const ranked = settings.query.form?.order === "largest" || settings.query.form?.order === "smallest";
  const count = settings.topGroups === undefined ? (ranked ? limit : undefined) : Math.min(settings.topGroups, limit ?? settings.topGroups);
  const cut = cutToTopGroups({ rows: result.data, groupColumn, count });
  const dateColumns = getDateColumns(result.columns, result.data);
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
      <ChartCutNote shown={cut.shown} total={cut.total} />
    </Stack>
  );
}

/** Draws the ready result shared with the gadget frame. */
export function ChartGadgetWidget({ block, settings, data, filters }: GadgetWidgetProps<ChartGadgetSettings>): ReactNode {
  const { load } = useGadgetResult({ block, data, filters, isReady: true });
  if (load?.status !== "ready" || load.result.type !== "rows") return null;
  return <ChartResult blockId={block.id} settings={settings} result={load.result.rows} />;
}
