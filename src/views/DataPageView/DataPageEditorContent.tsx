import { useParams } from "@tanstack/react-router";
import { BrokenPageNotice } from "@/views/DataPageView/notices/BrokenPageNotice/BrokenPageNotice";
import { ReloadNotice } from "@/views/DataPageView/notices/ReloadNotice/ReloadNotice";
import { DataPageEditor } from "@/views/DataPageView/page/DataPageEditor";
import { DataPageMessage } from "@/views/DataPageView/page/DataPageMessage";
import { DataPageProblem } from "@/views/DataPageView/page/DataPageProblem/DataPageProblem";
import { DataPageSkeleton } from "@/views/DataPageView/page/DataPageSkeleton/DataPageSkeleton";
import type { DataPageIdentity } from "./DataPageView";
import type { DataPageLoading } from "./storage/useLoadedDataPage/useLoadedDataPage";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  loading: DataPageLoading;
  attempt: number;
  onLoadAgain: () => void;
  page: DataPageIdentity | undefined;
  editorProps: Omit<
    ComponentProps<typeof DataPageEditor>,
    "document" | "revision" | "page" | "pageType" | "isReadOnly"
  >;
};

/** Renders the loaded editor or its loading, failed, or unreadable state. */
export function DataPageEditorContent({
  loading,
  attempt,
  onLoadAgain,
  page,
  editorProps,
}: Readonly<Props>): ReactNode {
  const { workspaceSlug } = useParams({ strict: false });
  return loading.status === "loading" ? (
    <DataPageSkeleton />
  ) : loading.status === "failed" ||
    loading.status === "unavailable-offline" ? (
    <DataPageMessage>
      <DataPageProblem
        onRetry={onLoadAgain}
        unavailableOffline={loading.status === "unavailable-offline"}
      />
    </DataPageMessage>
  ) : loading.result.status === "invalid" ? (
    <DataPageMessage>
      <BrokenPageNotice
        name={page?.name}
        workspaceSlug={page ? workspaceSlug : undefined}
      />
    </DataPageMessage>
  ) : loading.result.document === undefined ? (
    <DataPageMessage>
      <ReloadNotice dataPageId={page?.dataPageId} />
    </DataPageMessage>
  ) : (
    <DataPageEditor
      {...editorProps}
      key={attempt}
      startInTitle={attempt === 0 && editorProps.startInTitle}
      page={page}
      document={loading.result.document}
      pageType={loading.result.pageType}
      revision={loading.result.revision}
      isReadOnly={loading.result.status === "newer"}
    />
  );
}
