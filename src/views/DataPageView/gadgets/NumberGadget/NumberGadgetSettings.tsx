import { Trans, useLingui } from "@lingui/react/macro";
import { Button, SegmentedControl, Stack, Text, TextInput } from "@mantine/core";
import { hashKey } from "@tanstack/react-query";
import { useContext, useState } from "react";
import { GadgetSettingsContext } from "../GadgetSettingsContext";
import { AdvancedSql } from "../GadgetSetup/AdvancedSql";
import { AskInWords } from "../GadgetSetup/AskInWords";
import { DataQuestionFields } from "../GadgetSetup/DataQuestionFields";
import { DatasetSelect, useSetupDatasets } from "../GadgetSetup/DatasetSelect";
import { usePageDatasetIds } from "../GadgetSetup/usePageDatasetIds";
import { applyNumberQuestion, numberSuggestions } from "./numberQuestion";
import type { NumberGadgetSettings as Settings } from "$/models/DataPage/gadgets/NumberGadgetDescriptor/NumberGadgetDescriptor";
import type { ReactNode } from "react";

/** Edits the question and display unit for a headline number. */
export function NumberGadgetSettings({ settings, onChange }: Readonly<{ settings: Settings; onChange: (next: Settings) => void }>): ReactNode {
  const { t } = useLingui();
  const datasets = useSetupDatasets();
  const usedDatasetIds = usePageDatasetIds();
  const { blockId, showTitleControl } = useContext(GadgetSettingsContext);
  const [chooseData, setChooseData] = useState(false);
  const form = settings.query.form;
  const dataset = datasets.find(item => item.id === form?.datasetId);
  const baseQueryKey = hashKey([blockId, settings.query]);
  const writeQuery = (query: Settings["query"]): void => { setChooseData(false); onChange({ ...settings, query, valueColumn: undefined }); };
  return <Stack gap="sm">
    {form || chooseData || !settings.query.sql.trim() ? <>
      <DatasetSelect label={t`Data`} value={form?.datasetId} usedDatasetIds={usedDatasetIds} onChange={id => {
        const next = datasets.find(item => item.id === id);
        if (next) { setChooseData(false); onChange(applyNumberQuestion(settings, numberSuggestions(id, next.columns)[0]!)); }
      }} />
      {form ? <DataQuestionFields numberOnly question={form} columns={dataset?.columns.filter(column => column.detectedDataType !== "LIST") ?? []} onChange={question => onChange(applyNumberQuestion(settings, question))} /> : null}
    </> : <>
      <Text size="sm">{settings.query.question ? <Trans>Set by your question: ''{settings.query.question}''</Trans> : <Trans>Set in Advanced</Trans>}</Text>
      <Button variant="default" onClick={() => setChooseData(true)}><Trans>Choose data instead</Trans></Button>
    </>}
    <TextInput label={t`Unit`} value={settings.unit ?? ""} onChange={event => onChange({ ...settings, unit: event.currentTarget.value })} />
    <SegmentedControl aria-label={t`Unit position`} value={settings.unitPosition ?? "after"} data={[{ value: "before", label: t`Before` }, { value: "after", label: t`After` }]} onChange={value => onChange({ ...settings, unitPosition: value === "before" ? "before" : "after" })} />
    {showTitleControl}
    <AskInWords errorMessage={t`We couldn't turn this into a number. Try other words, or choose data instead.`} key={baseQueryKey} question={settings.query.question} onChange={writeQuery} />
    <AdvancedSql key={blockId} baseQueryKey={baseQueryKey} sql={settings.query.sql} onChange={writeQuery} />
  </Stack>;
}
