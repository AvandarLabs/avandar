import { useLingui } from "@lingui/react/macro";
import { Box, Text } from "@mantine/core";
import css from "./PageNotice.module.css";
import { useElementSize, useMergedRef } from "@mantine/hooks";
import { useEffect, useRef, useState } from "react";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { Logger } from "@/utils/Logger";
import { ReloadNotice } from "@/views/DataPageView/notices/ReloadNotice/ReloadNotice";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import { copyFailureMessage } from "@/views/DataPageView/storage/HeldVersions/copyFailureMessage";
import { DataPageConflictBand } from "./DataPageConflictBand";
import { DataPageHeldVersionList } from "./DataPageHeldVersionList";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { HeldVersions } from "@/views/DataPageView/storage/HeldVersions/useHeldVersions";
import type { ReactNode, Ref, RefObject } from "react";

function useConflictBand(
  options: Readonly<{ active: boolean; isLeaveDialogActive: boolean }>,
): Ref<HTMLDivElement> {
  const { active, isLeaveDialogActive } = options;
  const { ref, height } = useElementSize<HTMLDivElement>();
  const band = useRef<HTMLDivElement>(null);
  const bandRef = useMergedRef(ref, band);
  const focusedConflict = useRef(false);
  useEffect(() => {
    if (!active) {
      focusedConflict.current = false;
    } else if (
      !isLeaveDialogActive &&
      !focusedConflict.current &&
      band.current
    ) {
      focusedConflict.current = true;
      band.current.focus();
    }
  }, [active, isLeaveDialogActive]);
  useEffect(() => {
    const scrollArea = band.current?.parentElement;
    if (!active || !scrollArea) {
      return undefined;
    }
    scrollArea.style.setProperty("--data-page-sticky-offset", `${height}px`);
    return () => {
      scrollArea.style.removeProperty("--data-page-sticky-offset");
    };
  }, [height, active, ref]);
  return bandRef;
}

function useNoticeMountState(): RefObject<boolean> {
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return mounted;
}

type KeepHeldVersionState = {
  copyingId: string | undefined;
  error: string | undefined;
  keep: (id: string) => Promise<void>;
};

function useKeepHeldVersion(
  options: Readonly<{
    keepAsCopy: HeldVersions["keepAsCopy"];
    onOpenCopy: ((dataPageId: DataPage.Id) => void) | undefined;
  }>,
): KeepHeldVersionState {
  const { keepAsCopy, onOpenCopy } = options;
  const { i18n } = useLingui();
  const [copyingId, setCopyingId] = useState<string>();
  const [error, setError] = useState<string>();
  const mounted = useNoticeMountState();
  const copying = useRef(false);
  const keep = async (id: string) => {
    if (copying.current) {
      return;
    }
    copying.current = true;
    setCopyingId(id);
    setError(undefined);
    let dataPageId: DataPage.Id;
    try {
      dataPageId = await keepAsCopy(id);
    } catch (failure) {
      Logger.error(failure, {
        devMsg: "A held page version could not be copied",
      });
      if (mounted.current) {
        setError(i18n._(copyFailureMessage(failure)));
      }
      return;
    } finally {
      copying.current = false;
      if (mounted.current) {
        setCopyingId(undefined);
      }
    }
    // Staying on this page can leave a blocked navigation pending.
    if (mounted.current) {
      onOpenCopy?.(dataPageId);
    }
  };
  return { copyingId, error, keep };
}

function usePageNoticeState() {
  const user = useCurrentUser();
  const session = useDataPageEditorSession();
  const { saving, heldVersions, page } = session;
  const stale = saving.status === "stale";
  const bandRef = useConflictBand({
    active: stale || saving.status === "refused",
    isLeaveDialogActive: session.isLeaveDialogActive,
  });
  const { copyingId, error, keep } = useKeepHeldVersion({
    keepAsCopy: heldVersions.keepAsCopy,
    onOpenCopy: session.onOpenCopy,
  });
  const onScreen = heldVersions.versions.find((version) => {
    return version.isOnScreen;
  });
  const isSameAuthor =
    page !== undefined &&
    user !== undefined &&
    saving.conflictingAuthorId === user.id;
  return {
    session,
    stale,
    bandRef,
    copyingId,
    error,
    keep,
    onScreen,
    isSameAuthor,
  };
}

/** Shows the conflict choices and preserved versions above the page sheet. */
export function PageNotice(): ReactNode {
  const notice = usePageNoticeState();
  const { isReadOnly, heldVersions, page, saving } = notice.session;
  const { t } = useLingui();
  const refused = saving.status === "refused";
  return (
    <>
      {refused ? (
        <Box ref={notice.bandRef} className={css.band} tabIndex={-1} role="alert">
          <Text fw={600}>{t`You can no longer edit this dashboard`}</Text>
          <Text size="sm">
            {t`Your access was removed or the dashboard was deleted. Copy any text you want to keep. Ask the dashboard's owner or your workspace admin for access.`}
          </Text>
        </Box>
      ) : notice.stale ? (
        <DataPageConflictBand
          bandRef={notice.bandRef}
          isSameAuthor={notice.isSameAuthor}
          isSavedPage={page !== undefined}
          canCopy={heldVersions.canCopy}
          onScreenId={notice.onScreen?.id}
          copyingId={notice.copyingId}
          error={notice.error}
          onShowTheirs={heldVersions.showTheirs}
          onKeep={notice.keep}
        />
      ) : isReadOnly ? (
        <ReloadNotice dataPageId={page?.dataPageId} canRead />
      ) : null}
      <DataPageHeldVersionList
        heldVersions={refused ? { ...heldVersions, canCopy: false } : heldVersions}
        copyingId={notice.copyingId}
        onKeep={notice.keep}
        onDrop={notice.session.askToDropHeldVersion}
      />
      {!notice.stale && notice.error ? (
        <Text role="alert" size="sm" px="lg" py="sm">
          {notice.error}
        </Text>
      ) : null}
    </>
  );
}
