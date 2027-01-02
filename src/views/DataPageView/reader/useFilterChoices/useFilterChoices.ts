import { useCallback, useMemo, useState } from "react";
import { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

/** Keeps one reader's filter choices, starting from the page's saved values. */
export function useFilterChoices(document: DataPageDocument.T): {
  choices: FilterChoices;
  setChoices: (nextChoices: FilterChoices) => void;
  reset: () => void;
} {
  const start = useMemo(() => {
    return FilterChoices.fromDocument(document);
  }, [document]);
  const [changed, setChoices] = useState<FilterChoices>();
  const reset = useCallback(() => {
    setChoices(undefined);
  }, []);
  return { choices: changed ?? start, setChoices, reset };
}
