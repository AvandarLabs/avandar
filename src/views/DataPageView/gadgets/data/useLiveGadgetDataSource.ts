import { useMemo } from "react";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { createLiveGadgetDataSource } from "@/views/DataPageView/gadgets/data/createLiveGadgetDataSource/createLiveGadgetDataSource";
import type { GadgetDataSource } from "@/views/DataPageView/gadgets/GadgetDataSource.types";

/** The live data of the open workspace, the same one until it changes. */
export function useLiveGadgetDataSource(): GadgetDataSource {
  const workspace = useCurrentWorkspace();
  return useMemo(() => {
    return createLiveGadgetDataSource({ workspaceId: workspace.id });
  }, [workspace.id]);
}
