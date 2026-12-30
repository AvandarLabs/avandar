import { lazy, Suspense, useEffect } from "react";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { DataPageAccessDenials } from "@/clients/dataPages/drafts/DataPageAccessDenials/DataPageAccessDenials";
import { DataPageDraftClient } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import { isNewFormatConfig } from "@/clients/dataPages/drafts/isNewFormatConfig/isNewFormatConfig";
import { FeatureFlag, isFlagEnabled } from "@/config/FeatureFlagConfig";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { ReloadNotice } from "@/views/DataPageView/notices/ReloadNotice/ReloadNotice";
import { pageReloads } from "@/views/DataPageView/notices/ReloadNotice/pageReloads";
import { DataPageMessage } from "@/views/DataPageView/page/DataPageMessage";
import { DataPageSkeleton } from "@/views/DataPageView/page/DataPageSkeleton/DataPageSkeleton";
import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { UserClient } from "@/clients/UserClient";
import { DataPageEditorView } from "@/views/DataPagesApp/DataPageEditorView/DataPageEditorView";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";

// Reading a legacy page must not load the new editor's block code.
const SavedDataPageView = lazy(async () => {
  const module = await import("@/views/DataPageView/SavedDataPageView/SavedDataPageView");
  return { default: module.SavedDataPageView };
});

declare module "@tanstack/history" {
  interface HistoryState {
    startInTitle?: true;
    openDataPageCopy?: true;
  }
}

async function _canEditPage(options: Readonly<{
  dataPageId: DataPage.Id;
  accountId: User.Id | undefined;
}>): Promise<boolean> {
  const { dataPageId, accountId } = options;
  const accountPage = accountId === undefined ? undefined : { accountId, dataPageId };
  const rememberDenials = isFlagEnabled(FeatureFlag.EnableDataPages);
  let canEdit: boolean;
  try {
    canEdit = await UserClient.canAccessResource({ resourceType: "data_page", resourceId: dataPageId, minRole: "editor" });
  } catch (error) {
    if (rememberDenials && accountPage !== undefined && DataPageAccessDenials.has(accountPage)) {
      return false;
    }
    // Only editors can read a draft. The account's cached GET can answer
    // while access cannot be checked online. Saves still check permission.
    const hasDraft = await DataPageDraftClient.hasDraft({ dataPageId }).catch(() => false);
    if (hasDraft) {
      return true;
    }
    throw error;
  }
  if (accountPage !== undefined) {
    if (canEdit) {
      if (rememberDenials) {
        const session = await AuthClient.getCurrentSession().catch(() => undefined);
        // A newer account's allowance cannot clear the previous account's
        // denial while route context is catching up with an auth change.
        if (session?.user.id === accountPage.accountId) {
          DataPageAccessDenials.clear(accountPage);
        }
      }
    } else {
      // Locally created pages have no server row. A mirrored row alone
      // cannot distinguish that absence from revoked editor permission.
      const createdLocally = await DataPageDraftClient.isCreatedLocally({
        dataPageId, expectedAccountId: accountPage.accountId,
      }).catch(() => false);
      if (createdLocally) {
        return true;
      }
      if (rememberDenials) {
        DataPageAccessDenials.record(accountPage);
      }
    }
  }
  return canEdit;
}

/** Renders the data page editor for users with at least editor access. */
export const Route = createFileRoute(
  "/_auth/$workspaceSlug/dashboards/edit/$dataPageId",
)({
  beforeLoad: async ({ params, context }) => {
    const canEdit = await _canEditPage({
      dataPageId: params.dataPageId as DataPage.Id, accountId: context?.user?.id,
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
  },
  loader: async ({ params, context }) => {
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
      draftAccountId === undefined ? false : DataPageDraftClient.hasDraft({ dataPageId }),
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
  const { dataPage, hasDraft, draftAccountId } = Route.useLoaderData();
  const user = useCurrentUser();
  const isLegacy = !hasDraft && !isNewFormatConfig(dataPage.config);
  useEffect(() => {
    if (isLegacy) { pageReloads.clear(dataPage.id); }
  }, [isLegacy, dataPage.id]);
  // The auth owner invalidates routes on every identity change. Do not use
  // the previous account's draft-existence result while that load finishes.
  if (draftAccountId !== user?.id) { return <DataPageSkeleton />; }
  if (hasDraft && isFlagEnabled(FeatureFlag.EnableDataPages)) {
    return <Suspense fallback={<DataPageSkeleton />}><SavedDataPageView key={`${dataPage.id}:${draftAccountId}`} dataPage={dataPage} /></Suspense>;
  }
  if (!isLegacy) {
    return <DataPageMessage><ReloadNotice key={dataPage.id} dataPageId={dataPage.id} /></DataPageMessage>;
  }
  return (
    <DataPageEditorView dataPage={dataPage} workspaceSlug={workspaceSlug} />
  );
}
