import { useState } from "react";
import { DataPageView } from "@/views/DataPageView/DataPageView";
import { createBrowserDataPageStore } from "@/views/DataPageView/storage/createBrowserDataPageStore/createBrowserDataPageStore";
import type { ReactNode } from "react";

type Props = { workspaceId: string };

/**
 * One page per workspace, kept in this browser. Browser tests put a page there
 * before they open it, and never write to the database.
 */
export function DevDataPageView({ workspaceId }: Props): ReactNode {
  const [store] = useState(() => {
    return createBrowserDataPageStore({
      key: `avandar:dev-data-page:${workspaceId}`,
    });
  });
  return <DataPageView store={store} />;
}
