import { useState } from "react";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/**
 * Holds what a person types into the name or the description of a dataset page,
 * for `DatasetMetaHeader` and `DatasetMetaView`. Until the edit is saved or
 * canceled, the typed text stays, whatever loads meanwhile.
 *
 * Save with `seenDataset`, the dataset as it was when the typing began. The
 * newest one would hide that somebody else changed the same text since. Call
 * `clearDraft` when the save settles and when the field cancels the edit: a
 * draft that is left behind hides everything that loads later.
 */
export function useDatasetFieldDraft({
  dataset,
  field,
}: Readonly<{ dataset: Dataset.T; field: "name" | "description" }>): {
  text: string;
  seenDataset: Dataset.T;
  onChange: (nextText: string) => void;
  clearDraft: () => void;
} {
  const [draft, setDraft] = useState<{
    text: string;
    seenDataset: Dataset.T;
  }>();
  const seenDataset = draft?.seenDataset ?? dataset;

  return {
    text: draft?.text ?? dataset[field] ?? "",
    seenDataset,
    onChange: (nextText) => {
      setDraft({ text: nextText, seenDataset });
    },
    clearDraft: () => {
      setDraft(undefined);
    },
  };
}
