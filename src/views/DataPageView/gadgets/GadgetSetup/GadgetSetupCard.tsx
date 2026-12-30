import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Stack, Text } from "@mantine/core";
import { useState } from "react";
import { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";
import { applyDataQuestion, emptyChartSettings, withChartGroupLimit } from "../ChartGadget/applyDataQuestion/applyDataQuestion";
import { AskInWords } from "./AskInWords";
import { DatasetSelect, useSetupDatasets } from "./DatasetSelect";
import { describeDataQuestion } from "./describeDataQuestion";
import { usePageDatasetIds } from "./usePageDatasetIds";
import css from "./GadgetSetup.module.css";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { ReactNode } from "react";

/** Offers plain-words answers inside an empty chart block. The frame can announce and focus a completed block. */
export function GadgetSetupCard({ settings = emptyChartSettings, onChange, onAdded }: Readonly<{
  kind: "chart";
  settings?: ChartGadgetSettings;
  onChange: (next: ChartGadgetSettings) => void;
  onAdded?: (announcement: string) => void;
}>): ReactNode {
  const { t } = useLingui();
  const usedDatasetIds = usePageDatasetIds();
  const datasets = useSetupDatasets();
  const pageData = usedDatasetIds.filter(id => datasets.some(dataset => dataset.id === id));
  const [choice, setChoice] = useState<string>();
  const id = choice ?? (pageData.length === 1 ? pageData[0] : undefined);
  const dataset = datasets.find(item => item.id === id);
  const suggestions = dataset ? DataQuestion.suggest({ datasetId: dataset.id, columns: dataset.columns.filter(column => column.detectedDataType !== "LIST") }) : [];
  return <Stack className={css.card} gap="sm" p="md">
    <Text fw={600}><Trans>What should this chart show?</Trans></Text>
    <DatasetSelect usedDatasetIds={usedDatasetIds} value={id} onChange={setChoice} />
    {suggestions.length ? <Group gap="xs" role="group" aria-label={t`Suggested answers`}>
      {suggestions.map(question => {
        const label = describeDataQuestion(question);
        return <Button variant="default" size="compact-sm" className={css.wrapButton} key={DataQuestion.toSql(question)} onClick={() => {
          onChange(applyDataQuestion({ settings, question }));
          onAdded?.(t`${label} added`);
        }}>{label}</Button>;
      })}
    </Group> : null}
    <AskInWords onChange={query => {
      onChange(withChartGroupLimit({ ...settings, query }));
      onAdded?.(t`Chart added`);
    }} />
  </Stack>;
}
