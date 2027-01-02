import { useLingui } from "@lingui/react/macro";
import { useParams } from "@tanstack/react-router";
import { AppSlate } from "@/components/layouts/AppSlate/AppSlate";
import { BrokenPageNotice } from "@/views/DataPageView/notices/BrokenPageNotice/BrokenPageNotice";
import { ReloadNotice } from "@/views/DataPageView/notices/ReloadNotice/ReloadNotice";
import { DataPageEditor } from "@/views/DataPageView/page/DataPageEditor";
import { DataPageMessage } from "@/views/DataPageView/page/DataPageMessage";
import { DataPageProblem } from "@/views/DataPageView/page/DataPageProblem/DataPageProblem";
import { DataPageSkeleton } from "@/views/DataPageView/page/DataPageSkeleton/DataPageSkeleton";
import { PageViewLine } from "@/views/DataPageView/page/PageView/PageViewLine";
import { LiveDataPageReader } from "@/views/DataPageView/reader/LiveDataPageReader";
import type { DataPageIdentity } from "./DataPageView";
import type { DataPageLoading } from "./storage/useLoadedDataPage/useLoadedDataPage";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  loading: DataPageLoading;
  attempt: number;
  onLoadAgain: () => void;
  page: DataPageIdentity | undefined;
  isPhoneReader: boolean;
  editorProps: Omit<
    ComponentProps<typeof DataPageEditor>,
    "document" | "revision" | "page" | "pageType" | "isReadOnly"
  >;
};

function usePhoneReader(options: Readonly<Pick<Props, "attempt" | "page">>) {
  const { t } = useLingui();
  const dataPageId = options.page?.dataPageId;
  return (
    document: ComponentProps<typeof LiveDataPageReader>["document"],
    isNewer: boolean,
  ): ReactNode => {
    return (
      <AppSlate title={t`Page`} containerProps={{ bg: "white" }}>
        {isNewer ? <ReloadNotice dataPageId={dataPageId} canRead /> : null}
        <LiveDataPageReader
          key={options.attempt}
          document={document}
          notice={
            <PageViewLine text={t`Open this page on a computer to edit it.`} />
          }
        />
      </AppSlate>
    );
  };
}

/** Renders a loaded page or its loading, failed, or unreadable state. */
export function DataPageEditorContent({
  loading,
  attempt,
  onLoadAgain,
  page,
  isPhoneReader,
  editorProps,
}: Readonly<Props>): ReactNode {
  const renderPhoneReader = usePhoneReader({ attempt, page });
  const { workspaceSlug } = useParams({ strict: false });
  return loading.status === "loading" ? (
    <DataPageSkeleton />
  ) : loading.status === "failed" ? (
    <DataPageMessage>
      <DataPageProblem onRetry={onLoadAgain} />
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
  ) : isPhoneReader ? (
    renderPhoneReader(
      loading.result.document,
      loading.result.status === "newer",
    )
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
