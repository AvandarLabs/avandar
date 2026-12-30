import { isNewFormatConfig } from "@/clients/dataPages/drafts/isNewFormatConfig/isNewFormatConfig";
import { ReloadNotice } from "@/views/DataPageView/notices/ReloadNotice/ReloadNotice";
import { useLingui } from "@lingui/react/macro";
import { useEffect, useMemo } from "react";
import { notifyError } from "@/utils/notifications/notify";
import { getVersionFromAvaPageData } from "@/views/DataPagesApp/AvaPage/migrations/getVersionFromAvaPageData";
import { getAvaPageMetadataFromDataPage } from "@/views/DataPagesApp/AvaPage/utils/getAvaPageMetadataFromDataPage/getAvaPageMetadataFromDataPage";
import { upgradeAvaPageData } from "@/views/DataPagesApp/AvaPage/utils/upgradeAvaPageData";
import { useDataPagePuckConfig } from "@/views/DataPagesApp/DataPageEditorView/useDataPagePuckConfig/useDataPagePuckConfig";
import { DataPageViewerContent } from "@/views/DataPagesApp/DataPageViewerView/DataPageViewerContent";
import { useEnsurePublishedDataPageDatasets } from "@/views/DataPagesApp/DataPageViewerView/useEnsurePublishedDataPageDatasets/useEnsurePublishedDataPageDatasets";
import type { DataPage } from "$/models/DataPage/DataPage";
import "@puckeditor/core/puck.css";
import type { AvaPageGenericData } from "@/views/DataPagesApp/AvaPage/AvaPage.types";
import type { ReactNode } from "react";

type Props = {
  dataPage: DataPage.T;
  /**
   * "published" (default): a viewer route whose loader owns the access
   * decision. The view only asserts that the data page is published.
   * "preview": an authenticated preview that renders drafts from live data
   * and published data pages from their snapshots.
   */
  mode?: "published" | "preview";
  workspaceSlug?: string;
  /** Whether the current viewer can navigate back to the data page editor. */
  canEdit?: boolean;
  /** Puck id of a DataViz tile to scroll to and highlight once it renders. */
  highlightedTileId?: string;
};

function _getDataPageViewerData(
  options: Readonly<{ dataPage: DataPage.T; untitledDataPage: string }>,
): ReturnType<typeof upgradeAvaPageData> {
  const dataPageConfigData = options.dataPage.config as AvaPageGenericData;
  const puckData = {
    ...dataPageConfigData,
    root: {
      ...dataPageConfigData.root,
      props: {
        ...dataPageConfigData.root.props,
        title: options.dataPage.name || options.untitledDataPage,
        schemaVersion: getVersionFromAvaPageData(dataPageConfigData),
      },
    },
  };
  return upgradeAvaPageData(puckData);
}

function useDatasetLoadFailureNotification(
  options: Readonly<{
    error: Error | undefined;
    title: string;
    message: string;
  }>,
): void {
  const { error, title, message } = options;
  useEffect(
    function notifyDatasetLoadFailure() {
      if (!error) {
        return;
      }
      console.error(error);
      notifyError({ title, message });
    },
    [error, title, message],
  );
}

type RenderDataPageViewerOptions = {
  dataPage: DataPage.T;
  mode: "published" | "preview";
  workspaceSlug: string | undefined;
  canEdit: boolean;
  isLoadingDatasets: boolean;
  loadingDatasetsError: Error | undefined;
  config: ReturnType<typeof useDataPagePuckConfig>;
  data: ReturnType<typeof upgradeAvaPageData>;
  metadata: ReturnType<typeof getAvaPageMetadataFromDataPage> | undefined;
};

function useDataPageViewerMetadata(
  options: Readonly<{
    dataPage: DataPage.T;
    isMissingCommittedSnapshot: boolean;
    mode: "published" | "preview";
  }>,
): ReturnType<typeof getAvaPageMetadataFromDataPage> | undefined {
  return useMemo(() => {
    if (options.isMissingCommittedSnapshot) {
      return undefined;
    }
    return getAvaPageMetadataFromDataPage({
      dataPage: options.dataPage,
      surface: options.mode === "preview" ? "preview" : "published",
    });
  }, [options.dataPage, options.isMissingCommittedSnapshot, options.mode]);
}

type DataPageViewerState = Pick<
  RenderDataPageViewerOptions,
  "config" | "data" | "isLoadingDatasets" | "loadingDatasetsError" | "metadata"
>;

function useDataPageViewerState(
  options: Readonly<{
    dataPage: DataPage.T;
    mode: "published" | "preview";
  }>,
): DataPageViewerState {
  const { dataPage, mode } = options;
  const { t, i18n } = useLingui();
  const { isLoadingDatasets, error: loadingDatasetsError } =
    useEnsurePublishedDataPageDatasets(dataPage);
  const config = useDataPagePuckConfig({
    dataPageTitle: dataPage.name || t`Untitled dashboard`,
    workspaceId: dataPage.workspaceId,
    dataPageId: dataPage.id,
    i18n,
  });
  const untitledDataPage = t`Untitled dashboard`;
  const data = useMemo(() => {
    return _getDataPageViewerData({ dataPage, untitledDataPage });
  }, [dataPage, untitledDataPage]);
  useDatasetLoadFailureNotification({
    error: loadingDatasetsError,
    title: t`Unable to load dashboard datasets`,
    message: t`Please try again later.`,
  });
  const metadata = useDataPageViewerMetadata({
    dataPage,
    isMissingCommittedSnapshot:
      dataPage.visibility !== "draft" && !dataPage.snapshotRevision,
    mode,
  });
  return {
    config,
    data,
    isLoadingDatasets,
    loadingDatasetsError,
    metadata:
      mode === "published" && dataPage.visibility === "draft"
        ? undefined
        : metadata,
  };
}

/** Renders a published data page or authenticated publication preview. */
function DataPageOldFormatViewer({
  dataPage,
  mode = "published",
  workspaceSlug,
  canEdit = false,
  highlightedTileId,
}: Readonly<Props>): ReactNode {
  const state = useDataPageViewerState({ dataPage, mode });
  return (
    <DataPageViewerContent
      dataPage={dataPage}
      mode={mode}
      workspaceSlug={workspaceSlug}
      canEdit={canEdit}
      highlightedTileId={highlightedTileId}
      {...state}
    />
  );
}

/** Opens legacy viewer content or a public-safe notice for a new page format. */
export function DataPageViewerView(props: Readonly<Props>): ReactNode {
  if (isNewFormatConfig(props.dataPage.config)) {
    return <ReloadNotice key={props.dataPage.id} dataPageId={props.dataPage.id} />;
  }
  return <DataPageOldFormatViewer {...props} />;
}
