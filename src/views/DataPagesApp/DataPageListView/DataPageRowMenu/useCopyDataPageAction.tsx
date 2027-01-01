import { Plural, useLingui } from "@lingui/react/macro";
import { notifications } from "@mantine/notifications";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { copyStoredDataPage } from "@/clients/dataPages/drafts/copyStoredDataPage/copyStoredDataPage";
import { dataPageDraftKeys } from "@/clients/dataPages/drafts/dataPageDraftQueries";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { RefObject } from "react";

type CopyAction = {
  copyDataPage: (dataPage: DataPage.T) => void;
  isCopying: boolean;
};

async function _isCopyAuthorSignedIn(
  expectedAccountId: User.Id,
): Promise<boolean> {
  try {
    const session = await AuthClient.getCurrentSession();
    return session?.user.id === expectedAccountId;
  } catch (error) {
    Logger.error(error, { devMsg: "Could not check the page copy's account" });
    return false;
  }
}

type CopyRequest = {
  dataPage: DataPage.T;
  expectedAccountId: User.Id;
  slug: string;
};

function useCopyPage(mounted: RefObject<boolean>) {
  const { i18n, t } = useLingui();
  return async ({
    dataPage,
    expectedAccountId,
    stillCopyAuthor,
  }: Readonly<{
    dataPage: DataPage.T;
    expectedAccountId: User.Id;
    stillCopyAuthor: () => Promise<boolean>;
  }>): Promise<Awaited<ReturnType<typeof copyStoredDataPage>> | undefined> => {
    return await copyStoredDataPage({
      dataPage,
      expectedAccountId,
      translate: (message) => {
        return i18n._(message);
      },
    }).catch(async (error: unknown) => {
      Logger.error(error, { devMsg: "Could not make a page copy" });
      if ((await stillCopyAuthor()) && mounted.current) {
        notifyError(t`We couldn't make a copy. Try again.`);
      }
      return undefined;
    });
  };
}

function useNotifyCopyCreated(): (
  result: Readonly<{ missingPictureCount: number }>,
) => void {
  const { t } = useLingui();
  return (result) => {
    const hasMissingPictures = result.missingPictureCount > 0;
    notifications.show({
      title: t`This is the copy. The other page stays as it was.`,
      color: hasMissingPictures ? "warning" : "success",
      autoClose: hasMissingPictures ? 10_000 : undefined,
      message: hasMissingPictures ? (
        <Plural
          value={result.missingPictureCount}
          one="# picture could not be copied. Choose it again on this page."
          other="# pictures could not be copied. Choose them again on this page."
        />
      ) : undefined,
    });
  };
}

function useOpenCopy() {
  const { t } = useLingui();
  const navigate = useNavigate();
  return async ({
    slug,
    dataPageId,
    selectTitle,
    stillCopyAuthor,
  }: Readonly<{
    slug: string;
    dataPageId: DataPage.Id;
    selectTitle: true | undefined;
    stillCopyAuthor: () => Promise<boolean>;
  }>): Promise<boolean> => {
    try {
      await navigate({
        to: "/$workspaceSlug/dashboards/edit/$dataPageId",
        params: { workspaceSlug: slug, dataPageId: dataPageId },
        state: { startInTitle: selectTitle ? "select-all" : true },
      });
      return true;
    } catch (error) {
      Logger.error(error, { devMsg: "Could not open the page copy" });
      if (await stillCopyAuthor()) {
        notifyError(t`We couldn't open the copy. Open it from the page list.`);
      }
      return false;
    }
  };
}

function _refreshLists({
  queryClient,
  workspaceId,
  expectedAccountId,
}: Readonly<{
  queryClient: ReturnType<typeof useQueryClient>;
  workspaceId: DataPage.T["workspaceId"];
  expectedAccountId: User.Id;
}>): void {
  void queryClient.invalidateQueries({
    queryKey: DataPageClient.QueryKeys.getAll(),
  });
  void queryClient.invalidateQueries({
    queryKey: [...dataPageDraftKeys.summaries(workspaceId), expectedAccountId],
  });
}

type FinishCopyOptions = {
  request: Readonly<CopyRequest>;
  result: Extract<
    Awaited<ReturnType<typeof copyStoredDataPage>>,
    { status: "copied" }
  >;
  stillCopyAuthor: () => Promise<boolean>;
  mounted: RefObject<boolean>;
};

function useFinishCopy(): (
  options: Readonly<FinishCopyOptions>,
) => Promise<void> {
  const openCopy = useOpenCopy();
  const queryClient = useQueryClient();
  const notifyCopyCreated = useNotifyCopyCreated();
  return async ({ request, result, stillCopyAuthor, mounted }) => {
    const { dataPage, expectedAccountId, slug } = request;
    _refreshLists({
      queryClient,
      workspaceId: dataPage.workspaceId,
      expectedAccountId,
    });
    if (!mounted.current) {
      return;
    }
    const opened = await openCopy({
      slug,
      dataPageId: result.dataPageId,
      selectTitle: result.selectTitle,
      stillCopyAuthor,
    });
    if (!opened) {
      return;
    }
    if (!(await stillCopyAuthor())) {
      return;
    }

    notifyCopyCreated(result);
  };
}

function useCopyAndOpen({
  currentAccountId,
  mounted,
}: Readonly<{
  currentAccountId: RefObject<User.Id | undefined>;
  mounted: RefObject<boolean>;
}>): (request: Readonly<CopyRequest>) => Promise<void> {
  const { t } = useLingui();
  const finishCopy = useFinishCopy();
  const copyPage = useCopyPage(mounted);
  return async (request): Promise<void> => {
    const { dataPage, expectedAccountId } = request;
    const stillCopyAuthor = async (): Promise<boolean> => {
      const signedIn = await _isCopyAuthorSignedIn(expectedAccountId);
      return signedIn && currentAccountId.current === expectedAccountId;
    };
    if (!(await stillCopyAuthor()) || !mounted.current) {
      return;
    }

    const result = await copyPage({
      dataPage,
      expectedAccountId,
      stillCopyAuthor,
    });
    if (result === undefined || !(await stillCopyAuthor())) {
      return;
    }
    if (result.status === "unreadable") {
      if (mounted.current) {
        notifyError(
          t`This page was made with a newer version of Avandar. Reload, then copy it.`,
        );
      }
      return;
    }

    await finishCopy({ request, result, stillCopyAuthor, mounted });
  };
}

/**
 * Copies a saved page and opens its editor from an action such as a row menu.
 */
export function useCopyDataPageAction(): CopyAction {
  const { workspaceSlug } = useParams({ strict: false });
  const accountId = useCurrentUser()?.id;
  const currentAccountId = useRef(accountId);
  currentAccountId.current = accountId;
  const mounted = useRef(false);
  const pending = useRef(false);
  const [isCopying, setIsCopying] = useState(false);

  useEffect(function trackMountedState() {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const copyAndOpen = useCopyAndOpen({ currentAccountId, mounted });

  return {
    isCopying,
    copyDataPage: (dataPage) => {
      if (
        pending.current ||
        accountId === undefined ||
        workspaceSlug === undefined
      ) {
        return;
      }
      pending.current = true;
      setIsCopying(true);
      void copyAndOpen({
        dataPage,
        expectedAccountId: accountId,
        slug: workspaceSlug,
      }).finally(() => {
        pending.current = false;
        if (mounted.current) {
          setIsCopying(false);
        }
      });
    },
  };
}
