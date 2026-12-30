import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Input, SimpleGrid, Stack, Text, UnstyledButton } from "@mantine/core";
import { IconChartArea, IconChartBar, IconChartLine, IconChartPie, IconDots, IconTable } from "@tabler/icons-react";
import { hashKey } from "@tanstack/react-query";
import { useContext, useMemo, useState } from "react";
import { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { VizSettingsFormBody } from "@/components/VisualizationContainer/VizSettingsForm/VizSettingsFormBody/VizSettingsFormBody";
import { VizTypeSelect } from "@/components/VisualizationContainer/VizSettingsForm/VizTypeSelect/VizTypeSelect";
import { GadgetSettingsContext } from "../GadgetSettingsContext";
import { AdvancedSql } from "../GadgetSetup/AdvancedSql";
import { AskInWords } from "../GadgetSetup/AskInWords";
import { DataQuestionFields } from "../GadgetSetup/DataQuestionFields";
import { DatasetSelect, useSetupDatasets } from "../GadgetSetup/DatasetSelect";
import { usePageDatasetIds } from "../GadgetSetup/usePageDatasetIds";
import { applyDataQuestion, withChartGroupLimit } from "./applyDataQuestion/applyDataQuestion";
import { bindChartColumns } from "./bindChartColumns/bindChartColumns";
import css from "../GadgetSetup/GadgetSetup.module.css";
import type { ChartGadgetSettings as Settings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type { ReactNode } from "react";

/** Edits a chart's question, drawing, and advanced settings in sentence order. */
export function ChartGadgetSettings({ settings, onChange }: Readonly<{
  settings: Settings; onChange: (next: Settings) => void;
}>): ReactNode {
  const { t } = useLingui();
  const usedDatasetIds = usePageDatasetIds();
  const datasets = useSetupDatasets();
  const { blockId, result, showTitleControl } = useContext(GadgetSettingsContext);
  const bound = useMemo(() => {
    const registry = settings.columns.keyedBy === "columnId" ? settings.columns.registry : undefined;
    return bindChartColumns({ blockId: blockId ?? registry?.scopeKey ?? "", settings, columns: result?.columns ?? registry?.columns ?? [] });
  }, [settings, result, blockId]);
  // A new question can produce the identical SQL. Discard pending answers
  // whenever their base question changes, including after undo or a restore.
  const baseQueryKey = hashKey([blockId, settings.query]);
  const form = settings.query.form;
  const dataset = datasets.find(item => item.id === form?.datasetId);
  const [chooseData, setChooseData] = useState(false);
  const [more, setMore] = useState(false);
  const [colors, setColors] = useState(false);
  const writeQuestion = (question: DataQuestion.T): void => {
    setChooseData(false);
    onChange(applyDataQuestion({ settings, question }));
  };
  const writeQuery = (query: Settings["query"]): void => {
    setChooseData(false);
    onChange(withChartGroupLimit({ ...settings, query }));
  };
  const writeConfig = (config: AvaVizConfig.T, pickedDrawing = false): void => {
    const chosen = pickedDrawing || (settings.columns.keyedBy === "columnId" && settings.columns.vizConfig.vizTypeChosenByAuthor);
    const vizConfig = chosen ? { ...config, vizTypeChosenByAuthor: true as const } : config;
    onChange(withChartGroupLimit({ ...settings, columns: { keyedBy: "columnId", vizConfig,
      registry: { ...bound.registry, columns: [...bound.registry.columns] } } }));
  };
  const tiles = [
    { type: "bar", label: t`Bars`, icon: IconChartBar }, { type: "line", label: t`Line`, icon: IconChartLine },
    { type: "area", label: t`Area`, icon: IconChartArea }, { type: "pie", label: t`Pie`, icon: IconChartPie },
    { type: "table", label: t`Table`, icon: IconTable },
  ] as const;
  return <Stack gap="sm">
    {form || chooseData || !settings.query.sql.trim() ? <>
      <DatasetSelect label={t`Data`} value={form?.datasetId} usedDatasetIds={usedDatasetIds} onChange={id => {
        const next = datasets.find(item => item.id === id);
        if (next) writeQuestion(DataQuestion.suggest({ datasetId: id, columns: next.columns.filter(column => column.detectedDataType !== "LIST") })[0] ?? { datasetId: id, show: { type: "every_row" } });
      }} />
      {form ? <DataQuestionFields question={form} columns={dataset?.columns.filter(column => column.detectedDataType !== "LIST") ?? []} onChange={writeQuestion} /> : null}
    </> : <>
      <Text size="sm">{settings.query.question ? <Trans>Set by your question: ''{settings.query.question}''</Trans> : <Trans>Set in Advanced</Trans>}</Text>
      <Button variant="default" onClick={() => setChooseData(true)}><Trans>Choose data instead</Trans></Button>
    </>}
    <Stack role="group" aria-label={t`Draw as`} gap={2}>
      <Input.Label><Trans>Draw as</Trans></Input.Label>
      <SimpleGrid cols={3} spacing="xs">
        {tiles.map(({ type, label, icon: Icon }) => <UnstyledButton className={css.tile} key={type} aria-pressed={bound.vizConfig.vizType === type}
          onClick={() => writeConfig(AvaVizConfigs.convertVizConfig(bound.vizConfig, type), true)}>
          <Icon size={18} aria-hidden="true" /><Text size="xs">{label}</Text>
        </UnstyledButton>)}
        <UnstyledButton className={css.tile} aria-expanded={more} aria-pressed={!tiles.some(tile => tile.type === bound.vizConfig.vizType)} onClick={() => setMore(!more)}>
          <IconDots size={18} aria-hidden="true" /><Text size="xs"><Trans>More</Trans></Text>
        </UnstyledButton>
      </SimpleGrid>
      {more ? <VizTypeSelect vizConfig={bound.vizConfig} columns={bound.columns} builtInTypes={["scatter", "funnel", "radar", "bubble"]}
        label={t`More chart types`} onChange={target => writeConfig(typeof target === "string" ? AvaVizConfigs.convertVizConfig(bound.vizConfig, target) : target, true)} /> : null}
    </Stack>
    {showTitleControl}
    <AskInWords key={baseQueryKey} question={settings.query.question} onChange={writeQuery} />
    <Button variant="subtle" color="gray" aria-expanded={colors} onClick={() => setColors(!colors)}><Trans>Colors and labels</Trans></Button>
    {colors ? <VizSettingsFormBody columns={bound.columns} data={result?.data ?? []} vizConfig={bound.vizConfig} onVizConfigChange={writeConfig} /> : null}
    <AdvancedSql key={blockId} baseQueryKey={baseQueryKey} sql={settings.query.sql} onChange={writeQuery} />
  </Stack>;
}
