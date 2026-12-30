import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Stack, Text } from "@mantine/core";
import { useState } from "react";
import { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";
import { AskInWords } from "../GadgetSetup/AskInWords";
import { DatasetSelect, useSetupDatasets } from "../GadgetSetup/DatasetSelect";
import { describeDataQuestion } from "../GadgetSetup/describeDataQuestion";
import { usePageDatasetIds } from "../GadgetSetup/usePageDatasetIds";
import { applyNumberQuestion, numberSuggestions } from "./numberQuestion";
import css from "../GadgetSetup/GadgetSetup.module.css";
import type { NumberGadgetSettings } from "$/models/DataPage/gadgets/NumberGadgetDescriptor/NumberGadgetDescriptor";
import type { ReactNode } from "react";

/** Offers ungrouped questions in an unconfigured number block. */
export function NumberSetupCard({ settings = { query: { sql: "" } }, onChange, onAdded }: Readonly<{ settings?: NumberGadgetSettings; onChange: (next: NumberGadgetSettings) => void; onAdded?: (announcement: string) => void }>): ReactNode {
  const { t } = useLingui();
  const usedDatasetIds = usePageDatasetIds();
  const datasets = useSetupDatasets();
  const pageData = usedDatasetIds.filter(id => datasets.some(dataset => dataset.id === id));
  const [choice, setChoice] = useState<string>();
  const id = choice ?? (pageData.length === 1 ? pageData[0] : undefined);
  const dataset = datasets.find(item => item.id === id);
  const suggestions = dataset ? numberSuggestions(dataset.id, dataset.columns) : [];
  return <Stack className={css.card} gap="sm" p="md">
    <Text fw={600}><Trans>Which number?</Trans></Text>
    <DatasetSelect usedDatasetIds={usedDatasetIds} value={id} onChange={setChoice} />
    {suggestions.length ? <Group gap="xs" role="group" aria-label={t`Suggested answers`}>
      {suggestions.map(question => {
        const label = describeDataQuestion(question);
        return <Button variant="default" size="compact-sm" className={css.wrapButton} key={DataQuestion.toSql(question)} onClick={() => { onChange(applyNumberQuestion(settings, question)); onAdded?.(t`${label} added`); }}>{label}</Button>;
      })}
    </Group> : null}
    <AskInWords errorMessage={t`We couldn't turn this into a number. Try other words, or choose data instead.`} onChange={query => { onChange({ ...settings, query, valueColumn: undefined }); onAdded?.(t`Number added`); }} />
  </Stack>;
}
