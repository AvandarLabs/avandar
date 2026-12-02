import { createContext, useContext } from "react";
import type { TextFitCollector } from "./textFit.types";

/** Supplied by Node preflight. Absent while drawing for the screen or export. */
export const TextFitCollectorContext = createContext<
  TextFitCollector | undefined
>(undefined);

/** Returns the collector measuring this render, if any. */
export function useTextFitCollector(): TextFitCollector | undefined {
  return useContext(TextFitCollectorContext);
}
