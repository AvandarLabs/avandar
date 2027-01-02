import { createContext } from "react";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import type { GadgetDataSource } from "../gadgets/GadgetDataSource.types";

/** Data and filter controls shared by the reader blocks. */
export type Reader = {
  data: GadgetDataSource;
  mode: "read" | "print";
  filters: readonly DataPageDocument.Filter[];
  choices: FilterChoices;
  onChoose: (filterId: string, test: FilterTest | undefined) => void;
};

/**
 * Supplies ReaderGadget with the data and filter controls of DataPageReader.
 */
export const ReaderContext = createContext<Reader | undefined>(undefined);
