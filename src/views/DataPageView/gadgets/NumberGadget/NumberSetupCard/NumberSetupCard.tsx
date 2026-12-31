import { Trans, useLingui } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { AskInWords } from "../../GadgetSetup/AskInWords";
import { DatasetSelect } from "../../GadgetSetup/DatasetSelect";
import css from "../../GadgetSetup/GadgetSetup.module.css";
import { GadgetSuggestions } from "../../GadgetSetup/GadgetSuggestions";
import { useGadgetSetupDataset } from "../../GadgetSetup/useGadgetSetupDataset";
import {
  applyNumberQuestion,
  numberSuggestions,
} from "../numberQuestionHelpers/numberQuestionHelpers";
import type { NumberGadgetSettings } from "$/models/DataPage/gadgets/NumberGadgetDescriptor/NumberGadgetDescriptor";
import type { ReactNode } from "react";

/** Offers ungrouped questions in an unconfigured number block. */
export function NumberSetupCard({
  settings = { query: { sql: "" } },
  onChange,
  onAdded,
}: Readonly<{
  settings?: NumberGadgetSettings;
  onChange: (nextSettings: NumberGadgetSettings) => void;
  onAdded?: (announcement: string) => void;
}>): ReactNode {
  const { t } = useLingui();
  const { usedDatasetIds, dataset, id, setChoice } = useGadgetSetupDataset();
  const suggestions = dataset
    ? numberSuggestions(dataset.id, dataset.columns)
    : [];
  return (
    <Stack className={css.card} gap="sm" p="md">
      <Text fw={600}>
        <Trans>Which number?</Trans>
      </Text>
      <DatasetSelect
        usedDatasetIds={usedDatasetIds}
        value={id}
        onChange={setChoice}
      />
      <GadgetSuggestions
        suggestions={suggestions}
        onSelect={(question) => {
          onChange(applyNumberQuestion(settings, question));
        }}
        onAdded={onAdded}
      />
      <AskInWords
        errorMessage={t`We couldn't turn this into a number. Try other words, or choose data instead.`}
        onChange={(query) => {
          onChange({ ...settings, query, valueColumn: undefined });
          onAdded?.(t`Number added`);
        }}
      />
    </Stack>
  );
}
