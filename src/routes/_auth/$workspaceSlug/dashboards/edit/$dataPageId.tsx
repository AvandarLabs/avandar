import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { lazy, Suspense, useEffect } from "react";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { canEditSavedDataPage } from "@/clients/dataPages/drafts/canEditSavedDataPage/canEditSavedDataPage";
import { DataPageDraftClient } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import { isNewFormatConfig } from "@/clients/dataPages/drafts/isNewFormatConfig/isNewFormatConfig";
import { UserClient } from "@/clients/UserClient";
import { FeatureFlag, isFlagEnabled } from "@/config/FeatureFlagConfig";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { DataPageEditorView } from "@/views/DataPagesApp/DataPageEditorView/DataPageEditorView";
import { DataPageAccessDeniedView } from "@/views/DataPagesApp/DataPageViewerView/DataPageAccessDeniedView/DataPageAccessDeniedView";
import { pageReloads } from "@/views/DataPageView/notices/ReloadNotice/pageReloads";
import { ReloadNotice } from "@/views/DataPageView/notices/ReloadNotice/ReloadNotice";
import { DataPageMessage } from "@/views/DataPageView/page/DataPageMessage";
import { DataPageSkeleton } from "@/views/DataPageView/page/DataPageSkeleton/DataPageSkeleton";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";

// Reading a legacy page must not load the new editor's block code.
const SavedDataPageView = lazy(async () => {
  const module =
    await import("@/views/DataPageView/SavedDataPageView/SavedDataPageView");
  return { default: module.SavedDataPageView };
});

declare module "@tanstack/history" {
  interface HistoryState {
    startInTitle?: true | "select-all";
    openDataPageCopy?: true;
  }
}

async function _canEditPage(
  options: Readonly<{
    dataPageId: DataPage.Id;
    accountId: User.Id | undefined;
  }>,
): Promise<boolean | "draft-denied"> {
  const { dataPageId, accountId } = options;
  if (isFlagEnabled(FeatureFlag.EnableDataPages)) {
    return canEditSavedDataPage(dataPageId);
  }
  let canEdit: boolean;
  try {
    canEdit = await UserClient.canAccessResource({
      resourceType: "data_page",
      resourceId: dataPageId,
      minRole: "editor",
    });
  } catch (error) {
    // Only editors can read a draft. The account's cached GET can answer
    // while access cannot be checked online. Saves still check permission.
    const hasDraft = await DataPageDraftClient.hasDraft({ dataPageId }).catch(
      () => {
        return false;
      },
    );
    if (hasDraft) {
      return true;
    }
    throw error;
  }
  if (canEdit || accountId === undefined) {
    return canEdit;
  }
  // A local creation record lets this account reach the reload notice even
  // though the page has no server row. A mirrored row cannot supply proof.
  return DataPageDraftClient.isCreatedLocally({
    dataPageId,
    expectedAccountId: accountId,
  }).catch(() => {
    return false;
  });
}

/** Renders the data page editor for users with at least editor access. */
export const Route = createFileRoute(
  "/_auth/$workspaceSlug/dashboards/edit/$dataPageId",
)({
  beforeLoad: async ({ params, context }) => {
    const canEdit = await _canEditPage({
      dataPageId: params.dataPageId as DataPage.Id,
      accountId: context?.user?.id,
    });

    if (!canEdit) {
      throw redirect({
        to: "/$workspaceSlug/dashboards/preview/$dataPageId",
        params: {
          workspaceSlug: params.workspaceSlug,
          dataPageId: params.dataPageId,
        },
        replace: true,
      });
    }
    return isFlagEnabled(FeatureFlag.EnableDataPages)
      ? { draftAccessDenied: canEdit === "draft-denied" }
      : undefined;
  },
  loader: async ({ params, context }) => {
    if (
      context &&
      "draftAccessDenied" in context &&
      context.draftAccessDenied === true
    ) {
      return undefined;
    }
    const dataPageId = params.dataPageId as DataPage.Id;
    // Imported here, because loaders are in the bundle every page starts with
    // and this module brings the editor's blocks.
    const { waitForDataPageSaves } =
      await import("@/views/DataPagesApp/DataPageEditorView/dataPageSaveHelpers");
    // A save from an earlier visit may still be on its way to the server.
    await waitForDataPageSaves(dataPageId);
    const draftAccountId = context?.user?.id;
    const [dataPage, hasDraft] = await Promise.all([
      DataPageClient.getById({ id: dataPageId }),
      draftAccountId === undefined
        ? false
        : DataPageDraftClient.hasDraft({ dataPageId }),
    ]);

    if (!dataPage) {
      throw notFound();
    }

    return { dataPage, hasDraft, draftAccountId };
  },
  // The editor seeds its canvas once from the loaded data page.
  gcTime: 0,
  // Hovering a link would load a copy that opening the editor then starts from.
  preload: false,
  component: DataPageEditorPage,
});

function DataPageEditorPage(): JSX.Element {
  const { workspaceSlug } = Route.useParams();
  const loaded = Route.useLoaderData();
  const user = useCurrentUser();
  const dataPageId = loaded?.dataPage.id;
  const isLegacy =
    loaded !== undefined &&
    !loaded.hasDraft &&
    !isNewFormatConfig(loaded.dataPage.config);
  useEffect(
    function clearReadyLegacyPageReload() {
      if (isLegacy && dataPageId !== undefined) {
        pageReloads.clear(dataPageId);
      }
    },
    [isLegacy, dataPageId],
  );
  if (loaded === undefined) {
    return <DataPageAccessDeniedView />;
  }
  const { dataPage, hasDraft, draftAccountId } = loaded;
  // The auth owner invalidates routes on every identity change. Do not use
  // the previous account's draft-existence result while that load finishes.
  if (draftAccountId !== user?.id) {
    return <DataPageSkeleton />;
  }
  if (hasDraft && isFlagEnabled(FeatureFlag.EnableDataPages)) {
    return (
      <Suspense fallback={<DataPageSkeleton />}>
        <SavedDataPageView
          key={`${dataPage.id}:${draftAccountId}`}
          dataPage={dataPage}
        />
      </Suspense>
    );
  }
  if (!isLegacy) {
    return (
      <DataPageMessage>
        <ReloadNotice key={dataPage.id} dataPageId={dataPage.id} />
      </DataPageMessage>
    );
  }
  return (
    <DataPageEditorView dataPage={dataPage} workspaceSlug={workspaceSlug} />
  );
}
