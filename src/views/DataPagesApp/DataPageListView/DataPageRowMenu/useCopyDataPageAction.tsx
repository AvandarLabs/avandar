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

/** Copies a saved page and opens its editor from an action such as a row menu. */
export function useCopyDataPageAction(): CopyAction {
  const { i18n, t } = useLingui();
  const { workspaceSlug } = useParams({ strict: false });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const accountId = useCurrentUser()?.id;
  const currentAccountId = useRef(accountId);
  currentAccountId.current = accountId;
  const mounted = useRef(false);
  const pending = useRef(false);
  const [isCopying, setIsCopying] = useState(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const copyAndOpen = async (
    dataPage: DataPage.T,
    expectedAccountId: User.Id,
    slug: string,
  ): Promise<void> => {
    const stillCopyAuthor = async (): Promise<boolean> => {
      const signedIn = await _isCopyAuthorSignedIn(expectedAccountId);
      return signedIn && currentAccountId.current === expectedAccountId;
    };
    if (!(await stillCopyAuthor()) || !mounted.current) {
      return;
    }

    const result = await copyStoredDataPage({
      dataPage,
      expectedAccountId,
      translate: (message) => i18n._(message),
    }).catch(async (error: unknown) => {
      Logger.error(error, { devMsg: "Could not make a page copy" });
      if ((await stillCopyAuthor()) && mounted.current) {
        notifyError(t`We couldn't make a copy. Try again.`);
      }
      return undefined;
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

    void queryClient.invalidateQueries({
      queryKey: DataPageClient.QueryKeys.getAll(),
    });
    void queryClient.invalidateQueries({
      queryKey: [
        ...dataPageDraftKeys.summaries(dataPage.workspaceId),
        expectedAccountId,
      ],
    });
    if (!mounted.current) {
      return;
    }
    try {
      await navigate({
        to: "/$workspaceSlug/dashboards/edit/$dataPageId",
        params: { workspaceSlug: slug, dataPageId: result.dataPageId },
        state: { startInTitle: result.selectTitle ? "select-all" : true },
      });
    } catch (error) {
      Logger.error(error, { devMsg: "Could not open the page copy" });
      if (await stillCopyAuthor()) {
        notifyError(t`We couldn't open the copy. Open it from the page list.`);
      }
      return;
    }
    if (!(await stillCopyAuthor())) {
      return;
    }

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
      void copyAndOpen(dataPage, accountId, workspaceSlug).finally(() => {
        pending.current = false;
        if (mounted.current) {
          setIsCopying(false);
        }
      });
    },
  };
}
