import { Trans, useLingui } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";
import {
  applyDataQuestion,
  emptyChartSettings,
  withChartGroupLimit,
} from "../../ChartGadget/chartQuestionHelpers/chartQuestionHelpers";
import { AskInWords } from "../AskInWords";
import { DatasetSelect } from "../DatasetSelect";
import css from "../GadgetSetup.module.css";
import { GadgetSuggestions } from "../GadgetSuggestions";
import { useGadgetSetupDataset } from "../useGadgetSetupDataset";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { ReactNode } from "react";

function _getChartSuggestions(
  dataset: ReturnType<typeof useGadgetSetupDataset>["dataset"],
): DataQuestion.T[] {
  return dataset
    ? DataQuestion.suggest({
        datasetId: dataset.id,
        columns: dataset.columns.filter((column) => {
          return column.detectedDataType !== "LIST";
        }),
      })
    : [];
}

/**
 * Offers plain-words answers inside an empty chart block. The frame can
 * announce and focus a completed block.
 */
export function GadgetSetupCard({
  settings = emptyChartSettings,
  onChange,
  onAdded,
}: Readonly<{
  kind: "chart";
  settings?: ChartGadgetSettings;
  onChange: (nextSettings: ChartGadgetSettings) => void;
  onAdded?: (announcement: string) => void;
}>): ReactNode {
  const { t } = useLingui();
  const { usedDatasetIds, dataset, id, setChoice } = useGadgetSetupDataset();
  const suggestions = _getChartSuggestions(dataset);
  return (
    <Stack className={css.card} gap="sm" p="md">
      <Text fw={600}>
        <Trans>What should this chart show?</Trans>
      </Text>
      <DatasetSelect
        usedDatasetIds={usedDatasetIds}
        value={id}
        onChange={setChoice}
      />
      <GadgetSuggestions
        suggestions={suggestions}
        onSelect={(question) => {
          onChange(applyDataQuestion({ settings, question }));
        }}
        onAdded={onAdded}
      />
      <AskInWords
        onChange={(query) => {
          onChange(withChartGroupLimit({ ...settings, query }));
          onAdded?.(t`Chart added`);
        }}
      />
    </Stack>
  );
}
