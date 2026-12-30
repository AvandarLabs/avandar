import { ActionIcon } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Box, Button, Group, Stack, Text } from "@mantine/core";
import { useElementSize, useMergedRef } from "@mantine/hooks";
import { IconX } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { Logger } from "@/utils/Logger";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import { ReloadNotice } from "@/views/DataPageView/notices/ReloadNotice/ReloadNotice";
import { copyFailureMessage } from "@/views/DataPageView/storage/HeldVersions/copyFailureMessage";
import css from "./PageNotice.module.css";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { ReactNode } from "react";

/** Holds the conflict choice above the sheet and keeps earlier versions visible. */
export function PageNotice(): ReactNode {
  const { i18n, t } = useLingui();
  const user = useCurrentUser();
  const { saving, isReadOnly, heldVersions, page, onOpenCopy, askToDropHeldVersion, isLeaveDialogActive } = useDataPageEditorSession();
  const { ref, height } = useElementSize<HTMLDivElement>();
  const band = useRef<HTMLDivElement>(null);
  const bandRef = useMergedRef(ref, band);
  const stale = saving.status === "stale";
  const [copyingId, setCopyingId] = useState<string>();
  const [error, setError] = useState<string>();
  const mounted = useRef(true);
  const copying = useRef(false);
  const focusedConflict = useRef(false);
  const onScreen = heldVersions.versions.find((version) => version.isOnScreen);
  const offScreen = heldVersions.versions.filter((version) => !version.isOnScreen).toReversed();
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    if (!stale) {
      focusedConflict.current = false;
    } else if (!isLeaveDialogActive && !focusedConflict.current && band.current) {
      focusedConflict.current = true;
      band.current.focus();
    }
  }, [stale, isLeaveDialogActive]);
  useEffect(() => {
    const scrollArea = band.current?.parentElement;
    if (!stale || !scrollArea) {
      return undefined;
    }
    scrollArea.style.setProperty("--data-page-sticky-offset", `${height}px`);
    return () => { scrollArea.style.removeProperty("--data-page-sticky-offset"); };
  }, [height, stale, ref]);
  const keep = async (id: string) => {
    if (copying.current) {
      return;
    }
    copying.current = true;
    setCopyingId(id);
    setError(undefined);
    let dataPageId: DataPage.Id;
    try {
      dataPageId = await heldVersions.keepAsCopy(id);
    } catch (failure) {
      Logger.error(failure, { devMsg: "A held page version could not be copied" });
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
  return (
    <>
      {stale ? (
        <Box ref={bandRef} className={css.band} tabIndex={-1} role="alert">
          <div className={css.conflictContent}>
            <Stack gap="xxs">
              <Text size="sm" fw={650}>{page && user !== undefined && saving.conflictingAuthorId === user.id ? t`This page was changed in another tab or on another device.` : t`Someone else changed this page`}</Text>
              <Text fz={13} c="var(--mantine-color-neutral-palette-7)">
                {page && !heldVersions.canCopy
                  ? t`Your last changes are not saved. Copy any text you need before switching versions.`
                  : t`Your last changes are not saved.`}
              </Text>
            </Stack>
            <Group gap="sm" className={css.actions}>
              <Button variant="default" size="compact-sm" disabled={copyingId !== undefined} onClick={heldVersions.showTheirs}>{t`Show their version`}</Button>
              {heldVersions.canCopy && onScreen ? <Button variant="default" size="compact-sm" loading={copyingId === onScreen.id} disabled={copyingId !== undefined && copyingId !== onScreen.id} onClick={() => { void keep(onScreen.id); }}>{t`Keep mine as a copy`}</Button> : null}
            </Group>
          </div>
          {error ? <Text size="sm" mt="sm">{error}</Text> : null}
        </Box>
      ) : isReadOnly ? <ReloadNotice dataPageId={page?.dataPageId} canRead /> : null}
      <div className={css.lines}>
        {offScreen.map((version) => {
          const time = i18n.date(version.heldAt ?? Date.now(), { hour: "2-digit", minute: "2-digit" });
          return (
            <Group key={version.id} className={css.line} justify="space-between" gap="sm">
              <Text fz={13}>{heldVersions.versions.length > 1 ? t`Your version from ${time} is still here.` : t`This is the newer version. Yours is still here.`}</Text>
              <Group gap="xs">
                {heldVersions.canCopy ? <Button variant="default" size="compact-sm" loading={copyingId === version.id} disabled={copyingId !== undefined && copyingId !== version.id} onClick={() => { void keep(version.id); }}>{t`Keep mine as a copy`}</Button> : null}
                <ActionIcon variant="subtle" color="neutral" aria-label={t`Close my version`} disabled={copyingId !== undefined} onClick={() => askToDropHeldVersion(version.id)}><IconX size={16} /></ActionIcon>
              </Group>
            </Group>
          );
        })}
      </div>
      {!stale && error ? <Text role="alert" size="sm" px="lg" py="sm">{error}</Text> : null}
    </>
  );
}
