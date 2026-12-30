import { useLingui } from "@lingui/react/macro";
import { Anchor } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate, useParams, useRouter } from "@tanstack/react-router";
import { useMemo } from "react";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { DataPageView } from "@/views/DataPageView/DataPageView";
import { DataPageSkeleton } from "@/views/DataPageView/page/DataPageSkeleton/DataPageSkeleton";
import { createWorkspaceDataPageStore } from "@/views/DataPageView/storage/createWorkspaceDataPageStore/createWorkspaceDataPageStore";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { RegisteredRouter } from "@tanstack/react-router";
import type { ReactNode } from "react";

type Props = { dataPage: DataPage.T };

// A copy announcement belongs to one opening in this tab. Back and reload
// can replay history state, so keep the pending announcement in memory.
const pendingCopies = new WeakMap<RegisteredRouter, {
  accountId: User.Id;
  dataPageId: DataPage.Id;
  originalId: DataPage.Id;
}>();

/** Opens a workspace draft with storage and navigation bound to its account. */
export function SavedDataPageView({ dataPage }: Readonly<Props>): ReactNode {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const { t } = useLingui();
  const { workspaceSlug } = useParams({ strict: false });
  const { state } = useLocation();
  const navigate = useNavigate();
  const router = useRouter();
  const store = useMemo(() => user === undefined ? undefined : createWorkspaceDataPageStore({
    dataPageId: dataPage.id, workspaceId: dataPage.workspaceId, accountId: user.id, queryClient,
  }), [dataPage.id, dataPage.workspaceId, user?.id, queryClient]);
  if (!store || !user || !workspaceSlug) { return <DataPageSkeleton />; }
  const pageLink = (dataPageId: DataPage.Id, label: string, startInTitle?: true) => {
    const destination = { to: "/$workspaceSlug/dashboards/edit/$dataPageId" as const, params: { workspaceSlug, dataPageId }, state: { startInTitle } };
    return <Anchor size="sm" href={router.buildLocation(destination).href} onClick={(event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) { return; }
      event.preventDefault(); void navigate(destination);
    }}>{label}</Anchor>;
  };
  return <DataPageView
    key={`${dataPage.id}:${user.id}`}
    store={store}
    page={{ dataPageId: dataPage.id, workspaceId: dataPage.workspaceId, name: dataPage.name }}
    startInTitle={state.startInTitle}
    onReady={() => {
      const copy = pendingCopies.get(router);
      if (!state.openDataPageCopy || copy?.dataPageId !== dataPage.id) {
        return;
      }
      pendingCopies.delete(router);
      if (copy.accountId === user.id) {
        notifications.show({
          title: t`This is your copy`,
          color: "success",
          message: pageLink(copy.originalId, t`Open the original`),
        });
      }
    }}
    onOpenCopy={(dataPageId) => {
      pendingCopies.set(router, { accountId: user.id, dataPageId, originalId: dataPage.id });
      void navigate({
        to: "/$workspaceSlug/dashboards/edit/$dataPageId",
        params: { workspaceSlug, dataPageId },
        state: { startInTitle: true, openDataPageCopy: true },
      });
    }}
    onCopiesSaved={(copies) => {
      copies.forEach(({ dataPageId, name }) => {
        notifications.show({ title: t`Your version is saved as ${name}`, color: "success", message: pageLink(dataPageId, name, true) });
      });
    }}
  />;
}
