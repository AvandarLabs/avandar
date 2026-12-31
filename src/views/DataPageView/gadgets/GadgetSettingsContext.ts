import { createContext } from "react";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { ReactNode } from "react";

/**
 * Supplies block-owned controls and current results to an open settings form.
 */
export const GadgetSettingsContext = createContext<{
  blockId?: string;
  result?: QueryResult.T;
  isPlaceholderData?: boolean;
  showTitleControl?: ReactNode;
  filterSettings?: ReactNode;
}>({});
