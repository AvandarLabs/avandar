import { Plural, useLingui } from "@lingui/react/macro";
import { notifications } from "@mantine/notifications";
import { useQueryClient } from "@tanstack/react-query";
import {
  useLocation,
  useNavigate,
  useParams,
  useRouter,
} from "@tanstack/react-router";
import { useMemo } from "react";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { DataPageView } from "@/views/DataPageView/DataPageView";
import { DataPageSkeleton } from "@/views/DataPageView/page/DataPageSkeleton/DataPageSkeleton";
import { createWorkspaceDataPageStore } from "@/views/DataPageView/storage/createWorkspaceDataPageStore/createWorkspaceDataPageStore";
import { SavedDataPageLink } from "./SavedDataPageLink";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { CopiedDataPage } from "@/clients/dataPages/drafts/copyDataPage/copyDataPage";
import type { RegisteredRouter } from "@tanstack/react-router";
import type { ComponentProps, ReactNode } from "react";

type Props = { dataPage: DataPage.T };

// A copy announcement belongs to one opening in this tab. Back and reload
// can replay history state, so keep the pending announcement in memory.
const pendingCopies = new WeakMap<
  RegisteredRouter,
  CopiedDataPage & {
    accountId: User.Id;
    originalId: DataPage.Id;
  }
>();

type CopyActions = Pick<
  ComponentProps<typeof DataPageView>,
  "onReady" | "onOpenCopy" | "onCopiesSaved"
>;
type SavedCopyNavigation = {
  copy: CopiedDataPage;
  originalId: DataPage.Id;
  accountId: User.Id;
  workspaceSlug: string;
  router: RegisteredRouter;
  navigate: ReturnType<typeof useNavigate>;
};

function _openSavedCopy(options: Readonly<SavedCopyNavigation>): void {
  const { copy, originalId, accountId, workspaceSlug, router, navigate } =
    options;
  pendingCopies.set(router, {
    ...copy,
    accountId,
    originalId,
  });
  void navigate({
    to: "/$workspaceSlug/dashboards/edit/$dataPageId",
    params: { workspaceSlug, dataPageId: copy.dataPageId },
    state: {
      startInTitle: copy.selectTitle ? "select-all" : true,
      openDataPageCopy: true,
    },
  });
}

type CopyActionOptions = {
  originalId: DataPage.Id;
  workspaceSlug: string | undefined;
  accountId: User.Id | undefined;
  shouldAnnounceCopy: true | undefined;
};

type CopyAnnouncementOptions = {
  options: Readonly<CopyActionOptions>;
  workspaceSlug: string;
  router: RegisteredRouter;
  navigate: ReturnType<typeof useNavigate>;
  title: string;
  label: string;
};

function _showCopyNotification(
  options: Readonly<{
    title: string;
    missingPictureCount: number;
    warning: ReactNode;
    link: ReactNode;
  }>,
): void {
  const { title, missingPictureCount, warning, link } = options;
  const isPartial = missingPictureCount > 0;
  notifications.show({
    title,
    color: isPartial ? "warning" : "success",
    autoClose: isPartial ? 10_000 : undefined,
    message: isPartial ? (
      <>
        <div>{warning}</div>
        {link}
      </>
    ) : (
      link
    ),
  });
}

function _announceCopyOpening(params: Readonly<CopyAnnouncementOptions>): void {
  const { options, workspaceSlug, router, navigate, title, label } = params;
  const copy = pendingCopies.get(router);
  if (!options.shouldAnnounceCopy || copy?.dataPageId !== options.originalId) {
    return;
  }
  pendingCopies.delete(router);
  if (copy.accountId === options.accountId) {
    _showCopyNotification({
      title,
      missingPictureCount: copy.missingPictureCount,
      warning: (
        <Plural
          value={copy.missingPictureCount}
          one="# picture could not be copied. Choose it again on this page."
          other="# pictures could not be copied. Choose them again on this page."
        />
      ),
      link: (
        <SavedDataPageLink
          workspaceSlug={workspaceSlug}
          router={router}
          navigate={navigate}
          dataPageId={copy.originalId}
          label={label}
        />
      ),
    });
  }
}

function useSavedPageCopyActions(
  options: Readonly<CopyActionOptions>,
): CopyActions | undefined {
  const { originalId, workspaceSlug, accountId } = options;
  const { t } = useLingui();
  const router = useRouter();
  const navigate = useNavigate();
  const onCopiesSaved = useSavedCopyNotifications({
    workspaceSlug,
    router,
    navigate,
  });
  if (!workspaceSlug || accountId === undefined) {
    return undefined;
  }
  return {
    onReady: () => {
      _announceCopyOpening({
        options,
        workspaceSlug,
        router,
        navigate,
        title: t`This is your copy`,
        label: t`Open the original`,
      });
    },
    onOpenCopy: (copy) => {
      _openSavedCopy({
        copy,
        originalId,
        accountId,
        workspaceSlug,
        router,
        navigate,
      });
    },
    onCopiesSaved,
  };
}

function useSavedCopyNotifications(
  options: Readonly<{
    workspaceSlug: string | undefined;
    router: RegisteredRouter;
    navigate: ReturnType<typeof useNavigate>;
  }>,
): NonNullable<CopyActions["onCopiesSaved"]> {
  const { workspaceSlug, router, navigate } = options;
  const { t } = useLingui();
  return (copies) => {
    if (workspaceSlug === undefined) {
      return;
    }
    copies.forEach(({ dataPageId, name, missingPictureCount, selectTitle }) => {
      _showCopyNotification({
        title: t`Your version is saved as ${name}`,
        missingPictureCount,
        warning: (
          <Plural
            value={missingPictureCount}
            one="# picture could not be copied. Choose it again there."
            other="# pictures could not be copied. Choose them again there."
          />
        ),
        link: (
          <SavedDataPageLink
            workspaceSlug={workspaceSlug}
            router={router}
            navigate={navigate}
            dataPageId={dataPageId}
            label={name}
            startInTitle={selectTitle ? "select-all" : true}
          />
        ),
      });
    });
  };
}

/** Opens a workspace draft with storage and navigation bound to its account. */
export function SavedDataPageView({ dataPage }: Readonly<Props>): ReactNode {
  const accountId = useCurrentUser()?.id;
  const queryClient = useQueryClient();
  const { workspaceSlug } = useParams({ strict: false });
  const { state } = useLocation();
  const store = useMemo(() => {
    return accountId === undefined
      ? undefined
      : createWorkspaceDataPageStore({
          dataPageId: dataPage.id,
          workspaceId: dataPage.workspaceId,
          accountId,
          queryClient,
        });
  }, [dataPage.id, dataPage.workspaceId, accountId, queryClient]);
  const copyActions = useSavedPageCopyActions({
    originalId: dataPage.id,
    workspaceSlug,
    accountId,
    shouldAnnounceCopy: state.openDataPageCopy,
  });
  if (
    !store ||
    accountId === undefined ||
    !workspaceSlug ||
    copyActions === undefined
  ) {
    return <DataPageSkeleton />;
  }
  return (
    <DataPageView
      key={`${dataPage.id}:${accountId}`}
      store={store}
      page={{
        dataPageId: dataPage.id,
        workspaceId: dataPage.workspaceId,
        name: dataPage.name,
      }}
      startInTitle={state.startInTitle}
      {...copyActions}
    />
  );
}
