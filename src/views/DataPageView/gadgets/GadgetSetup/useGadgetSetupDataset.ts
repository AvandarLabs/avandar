import { useState } from "react";
import { usePageDatasetIds } from "./usePageDatasetIds";
import { useSetupDatasets } from "./useSetupDatasets";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/** Picks the default dataset or an explicit choice for a gadget setup card. */
export function useGadgetSetupDataset(): {
  usedDatasetIds: readonly string[];
  dataset: Dataset.WithColumns | undefined;
  id: string | undefined;
  setChoice: (id: string) => void;
} {
  const usedDatasetIds = usePageDatasetIds();
  const datasets = useSetupDatasets();
  const pageData = usedDatasetIds.filter((id) => {
    return datasets.some((dataset) => {
      return dataset.id === id;
    });
  });
  const [choice, setChoice] = useState<string>();
  const id = choice ?? (pageData.length === 1 ? pageData[0] : undefined);
  const dataset = datasets.find((item) => {
    return item.id === id;
  });
  return { usedDatasetIds, dataset, id, setChoice };
}
