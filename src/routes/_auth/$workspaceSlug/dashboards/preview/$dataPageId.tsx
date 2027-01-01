import {
  DefaultGlobalNotFound,
  createFileRoute,
  notFound,
} from "@tanstack/react-router";
import { z } from "zod";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { isNewFormatConfig } from "@/clients/dataPages/drafts/isNewFormatConfig/isNewFormatConfig";
import { UserClient } from "@/clients/UserClient";
import { FeatureFlag, isFlagEnabled } from "@/config/FeatureFlagConfig";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import { DataPageAccessDeniedView } from "@/views/DataPagesApp/DataPageViewerView/DataPageAccessDeniedView/DataPageAccessDeniedView";
import { DataPageViewerView } from "@/views/DataPagesApp/DataPageViewerView/DataPageViewerView";
import { DraftReaderView } from "@/views/DataPageView/DraftReaderView/DraftReaderView";
import { NotPublishedYetView } from "@/views/DataPageView/DraftReaderView/NotPublishedYetView";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { ReactNode } from "react";

/**
 * `tile` names a DataViz block to scroll to and highlight, set by a link to
 * one tile, such as a tile mentioned in a comment. An empty or malformed
 * value is dropped rather than failing the page.
 */
const DataPagePreviewSearchSchema = z.object({
  tile: z.string().min(1).optional().catch(undefined),
});

type PreviewWithoutDraft =
  | { kind: "unpublished" }
  | { kind: "legacy"; dataPage: DataPage.T };

type Preview =
  | {
      kind: "legacy";
      dataPage: DataPage.T;
      canEdit: boolean;
    }
  | {
      kind: "draft";
      accountId: User.Id;
      dataPageId: DataPage.Id;
      fallback: PreviewWithoutDraft;
    };

/**
 * Renders an authenticated data page preview. The editor return control is
 * available only to users who currently have at least editor access.
 */
export const Route = createFileRoute(
  "/_auth/$workspaceSlug/dashboards/preview/$dataPageId",
)({
  validateSearch: DataPagePreviewSearchSchema,
  loader: async ({ params }): Promise<Preview> => {
    const dataPageId = params.dataPageId as DataPage.Id;
    const showDrafts = isFlagEnabled(FeatureFlag.EnableDataPages);
    const openingSession = showDrafts
      ? await AuthClient.getCurrentSession()
      : undefined;
    const accountId = openingSession?.user.id as User.Id | undefined;
    const dataPage = await DataPageClient.getById({ id: dataPageId });
    if (!dataPage) {
      throw notFound();
    }

    if (!showDrafts) {
      const canEdit = await UserClient.canAccessResource({
        resourceType: "data_page",
        resourceId: dataPageId,
        minRole: "editor",
      });
      return { kind: "legacy", dataPage, canEdit };
    }
    if (
      accountId === undefined ||
      (await AuthClient.getCurrentSession())?.user.id !== accountId
    ) {
      throw notFound();
    }
    return {
      kind: "draft",
      accountId,
      dataPageId: dataPage.id,
      fallback: isNewFormatConfig(dataPage.config)
        ? { kind: "unpublished" }
        : { kind: "legacy", dataPage },
    };
  },
  preload: false,
  gcTime: 0,
  notFoundComponent: DefaultGlobalNotFound,
  component: DataPagePreviewPage,
});

function _renderPreviewWithoutDraft(
  options: Readonly<{
    preview: PreviewWithoutDraft;
    canEdit: boolean;
    workspaceSlug: string;
    tile?: string;
  }>,
): ReactNode {
  const { preview, canEdit, workspaceSlug, tile } = options;
  if (preview.kind === "unpublished") {
    return <NotPublishedYetView />;
  }
  if (!canEdit && preview.dataPage.visibility === "draft") {
    return <DataPageAccessDeniedView />;
  }

  return (
    <DataExplorerStateManager.Provider>
      <DataPageViewerView
        dataPage={preview.dataPage}
        mode="preview"
        workspaceSlug={workspaceSlug}
        canEdit={canEdit}
        highlightedTileId={tile}
      />
    </DataExplorerStateManager.Provider>
  );
}

function DataPagePreviewPage(): ReactNode {
  const { workspaceSlug } = Route.useParams();
  const preview = Route.useLoaderData();
  const { tile } = Route.useSearch();
  if (preview.kind !== "draft") {
    return _renderPreviewWithoutDraft({
      preview,
      canEdit: preview.canEdit,
      workspaceSlug,
      tile,
    });
  }
  const { fallback } = preview;
  return (
    <DraftReaderView
      key={`${preview.dataPageId}:${preview.accountId}`}
      dataPageId={preview.dataPageId}
      accountId={preview.accountId}
      name={fallback.kind === "legacy" ? fallback.dataPage.name : undefined}
      workspaceSlug={workspaceSlug}
      tileId={tile}
      renderFallback={(canEdit) => {
        return _renderPreviewWithoutDraft({
          preview: fallback,
          canEdit,
          workspaceSlug,
          tile,
        });
      }}
    />
  );
}
