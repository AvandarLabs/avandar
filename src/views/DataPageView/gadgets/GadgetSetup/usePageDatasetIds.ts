import { useContext, useState } from "react";
import { GadgetPageContext } from "../GadgetPageContext";

/** Takes a snapshot of data in reading order when a setup field opens. */
export function usePageDatasetIds(): readonly string[] {
  const page = useContext(GadgetPageContext);
  const [ids] = useState(() => {
    return [...new Set(page.getDatasetIds())];
  });
  return ids;
}
