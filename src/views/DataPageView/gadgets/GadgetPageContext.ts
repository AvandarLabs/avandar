import { createContext } from "react";

export type GadgetPage = {
  /** Data used on this page, in reading order. */
  getDatasetIds: () => readonly string[];
};

/** Lets setup fields read the current page's data without subscribing to editor changes. */
export const GadgetPageContext = createContext<GadgetPage>({ getDatasetIds: () => [] });
