import { Stack } from "@mantine/core";
import { hashKey } from "@tanstack/react-query";
import { useContext, useMemo, useState } from "react";
import { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";
import { makeColumnSlotsFromAvaVizConfig } from "$/models/vizs/AvaVizConfig/makeColumnSlotsFromAvaVizConfig";
import { GadgetSettingsContext } from "../GadgetSettingsContext";
import { GadgetSettingsData } from "../GadgetSetup/GadgetSettingsData";
import { bindChartColumns } from "./bindChartColumns/bindChartColumns";
import { ChartDrawingSettings } from "./ChartDrawingSettings";
import { ChartExtraSettings } from "./ChartExtraSettings";
import {
  applyDataQuestion,
  withChartGroupLimit,
} from "./chartQuestionHelpers/chartQuestionHelpers";
import type { ChartGadgetSettings as Settings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type { ReactNode } from "react";

type ChartGadgetSettingsProps = Readonly<{
  settings: Settings;
  onChange: (nextSettings: Settings) => void;
}>;

/** The settings with a drawing picked, or changed, for its bound columns. */
function _withVizConfig({
  settings,
  config,
  pickedDrawing,
  registry,
}: {
  settings: Settings;
  config: AvaVizConfig.T;
  pickedDrawing: boolean;
  registry: ReturnType<typeof bindChartColumns>["registry"];
}): Settings {
  const chosen =
    pickedDrawing ||
    (settings.columns.keyedBy === "columnId" &&
      settings.columns.vizConfig.vizTypeChosenByAuthor);
  const vizConfig = chosen
    ? { ...config, vizTypeChosenByAuthor: true as const }
    : config;
  return withChartGroupLimit({
    ...settings,
    columns: {
      keyedBy: "columnId",
      vizConfig,
      registry: { ...registry, columns: [...registry.columns] },
    },
  });
}

function useBoundChartSettings({
  settings,
  onChange,
}: ChartGadgetSettingsProps) {
  const {
    blockId,
    result,
    isPlaceholderData,
    showTitleControl,
    filterSettings,
  } = useContext(GadgetSettingsContext);
  const bound = useMemo(() => {
    const registry =
      settings.columns.keyedBy === "columnId"
        ? settings.columns.registry
        : undefined;
    return bindChartColumns({
      blockId: blockId ?? registry?.scopeKey ?? "",
      settings,
      columns: result?.columns ?? registry?.columns ?? [],
      columnsAreCurrent: result !== undefined && !isPlaceholderData,
    });
  }, [settings, result, blockId, isPlaceholderData]);
  const writeConfig = (config: AvaVizConfig.T, pickedDrawing = false): void => {
    const { registry } = bound;
    onChange(_withVizConfig({ settings, config, pickedDrawing, registry }));
  };
  return {
    blockId,
    result,
    showTitleControl,
    filterSettings,
    bound,
    writeConfig,
  };
}

function _suggestFirstQuestion(dataset: Dataset.WithColumns): DataQuestion.T {
  const question = DataQuestion.suggest({
    datasetId: dataset.id,
    columns: dataset.columns.filter((column) => {
      return column.detectedDataType !== "LIST";
    }),
  })[0];
  return question ?? { datasetId: dataset.id, show: { type: "every_row" } };
}

function _applyEditedQuery({
  blockId,
  settings,
  columns,
}: {
  blockId: string;
  settings: Settings;
  columns?: readonly QueryResult.Column[];
}): Settings {
  if (
    !makeColumnSlotsFromAvaVizConfig<string>(settings.columns.vizConfig).some(
      (slot) => {
        return slot.key !== undefined;
      },
    )
  ) {
    return withChartGroupLimit(settings);
  }
  const boundQuery = columns
    ? bindChartColumns({
        blockId,
        settings,
        columns,
        refitInvalidColumnNames: true,
      })
    : undefined;
  return withChartGroupLimit(
    boundQuery
      ? {
          ...settings,
          columns: {
            keyedBy: "columnId",
            vizConfig: boundQuery.vizConfig,
            registry: {
              ...boundQuery.registry,
              columns: [...boundQuery.registry.columns],
            },
          },
        }
      : settings,
  );
}

function useChartQuerySettings({
  blockId,
  settings,
  onChange,
}: ChartGadgetSettingsProps & { blockId: string }) {
  const [chooseData, setChooseData] = useState(false);
  const writeQuestion = (question: DataQuestion.T): void => {
    setChooseData(false);
    onChange(applyDataQuestion({ settings, question }));
  };
  const writeQuery = (
    query: Settings["query"],
    columns?: readonly QueryResult.Column[],
  ): void => {
    setChooseData(false);
    onChange(
      _applyEditedQuery({
        blockId,
        settings: { ...settings, query },
        columns,
      }),
    );
  };
  return { chooseData, setChooseData, writeQuestion, writeQuery };
}

/** Edits a chart's question, drawing, and advanced settings. */
export function ChartGadgetSettings({
  settings,
  onChange,
}: ChartGadgetSettingsProps): ReactNode {
  const chart = useBoundChartSettings({ settings, onChange });
  const { blockId, bound, writeConfig } = chart;
  const baseQueryKey = hashKey([blockId, settings.query]);
  const { chooseData, setChooseData, writeQuestion, writeQuery } =
    useChartQuerySettings({
      blockId: blockId ?? bound.registry.scopeKey,
      settings,
      onChange,
    });
  return (
    <Stack gap="sm">
      <GadgetSettingsData
        query={settings.query}
        chooseData={chooseData}
        onChoose={() => {
          setChooseData(true);
        }}
        onDataset={(dataset) => {
          writeQuestion(_suggestFirstQuestion(dataset));
        }}
        onQuestion={writeQuestion}
      />
      <ChartDrawingSettings bound={bound} writeConfig={writeConfig} />
      {chart.showTitleControl}
      {chart.filterSettings}
      <ChartExtraSettings
        blockId={blockId}
        baseQueryKey={baseQueryKey}
        query={settings.query}
        writeQuery={writeQuery}
        bound={bound}
        rows={chart.result?.data}
        writeConfig={writeConfig}
      />
    </Stack>
  );
}
