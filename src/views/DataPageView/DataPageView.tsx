import { DataPageEditor } from "@/views/DataPageView/page/DataPageEditor";
import { DataPageMessage } from "@/views/DataPageView/page/DataPageMessage";
import { DataPageSkeleton } from "@/views/DataPageView/page/DataPageSkeleton/DataPageSkeleton";
import { useLoadedDataPage } from "@/views/DataPageView/storage/useLoadedDataPage";
import type { DataPageStore } from "@/views/DataPageView/storage/DataPageStore.types";
import type { ReactNode } from "react";

type Props = { store: DataPageStore };

/**
 * A page of text and live data that people write and lay out by hand. It opens
 * once per mount: give it a new `key` to open another page. A page that cannot
 * be read is never written.
 */
export function DataPageView({ store }: Props): ReactNode {
  const { loading, onRetry } = useLoadedDataPage(store);
  if (loading.status === "loading") {
    return <DataPageSkeleton />;
  }
  if (loading.status === "failed") {
    return <DataPageMessage reason="failed" onRetry={onRetry} />;
  }
  const { result } = loading;
  const { revision } = result;
  if (result.status === "invalid") {
    return <DataPageMessage reason="invalid" />;
  }
  const { document } = result;
  if (document === undefined) {
    return <DataPageMessage reason="newer" />;
  }
  return (
    <DataPageEditor
      document={document}
      revision={revision}
      store={store}
      isReadOnly={result.status === "newer"}
    />
  );
}
