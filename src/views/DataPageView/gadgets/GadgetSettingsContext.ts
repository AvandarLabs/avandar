import { createContext } from "react";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { ReactNode } from "react";

type GadgetSettingsContextValue = {
  blockId?: string;
  result?: QueryResult.T;
  isPlaceholderData?: boolean;
  showTitleControl?: ReactNode;
  filterSettings?: ReactNode;
};

/**
 * Supplies block-owned controls and current results to an open settings form.
 */
export const GadgetSettingsContext = createContext<GadgetSettingsContextValue>(
  {},
);
