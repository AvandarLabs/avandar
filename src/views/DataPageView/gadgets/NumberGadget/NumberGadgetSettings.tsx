import { Stack } from "@mantine/core";
import { hashKey } from "@tanstack/react-query";
import { useContext, useState } from "react";
import { GadgetSettingsContext } from "../GadgetSettingsContext";
import { GadgetSettingsData } from "../GadgetSetup/GadgetSettingsData";
import { NumberQueryOptions } from "./NumberQueryOptions";
import {
  applyNumberQuestion,
  numberSuggestions,
} from "./numberQuestionHelpers/numberQuestionHelpers";
import { NumberUnitSettings } from "./NumberUnitSettings";
import type { NumberGadgetSettings as Settings } from "$/models/DataPage/gadgets/NumberGadgetDescriptor/NumberGadgetDescriptor";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ReactNode } from "react";

/** Edits the question and display unit for a headline number. */
export function NumberGadgetSettings({
  settings,
  onChange,
}: Readonly<{
  settings: Settings;
  onChange: (nextSettings: Settings) => void;
}>): ReactNode {
  const { blockId, showTitleControl, filterSettings } = useContext(
    GadgetSettingsContext,
  );
  const [chooseData, setChooseData] = useState(false);
  const chooseDataset = (dataset: Dataset.WithColumns): void => {
    setChooseData(false);
    const question = numberSuggestions(dataset.id, dataset.columns)[0]!;
    onChange(applyNumberQuestion(settings, question));
  };
  const baseQueryKey = hashKey([blockId, settings.query]);
  const writeQuery = (query: Settings["query"]): void => {
    setChooseData(false);
    onChange({ ...settings, query, valueColumn: undefined });
  };
  return (
    <Stack gap="sm">
      <GadgetSettingsData
        numberOnly
        query={settings.query}
        chooseData={chooseData}
        onChoose={() => {
          setChooseData(true);
        }}
        onDataset={chooseDataset}
        onQuestion={(question) => {
          onChange(applyNumberQuestion(settings, question));
        }}
      />
      <NumberUnitSettings settings={settings} onChange={onChange} />
      {showTitleControl}
      {filterSettings}
      <NumberQueryOptions
        {...{ blockId, baseQueryKey, query: settings.query, writeQuery }}
      />
    </Stack>
  );
}
