import { Tooltip } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Button, Group, Text, VisuallyHidden } from "@mantine/core";
import { useEffect, useId, useRef, useState } from "react";
import { usePlatformInfo } from "@/hooks/usePlatformInfo/usePlatformInfo";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { DataPageSaving } from "@/views/DataPageView/storage/useDataPageSaving/useDataPageSaving";
import type { ReactNode } from "react";

function useOnline(): boolean {
  const [online, setOnline] = useState(() => {
    return navigator.onLine;
  });
  useEffect(() => {
    const onOnline = () => {
      return setOnline(true);
    };
    const onOffline = () => {
      return setOnline(false);
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);
  return online;
}

function useDelayedSaving(
  options: Readonly<{
    status: DataPageSaving["status"];
    failureEpisode: boolean;
  }>,
): boolean {
  const { status, failureEpisode } = options;
  const [showSaving, setShowSaving] = useState(false);
  useEffect(() => {
    if (status !== "saving" || failureEpisode) {
      setShowSaving(false);
      return undefined;
    }
    const timer = setTimeout(() => {
      return setShowSaving(true);
    }, 400);
    return () => {
      return clearTimeout(timer);
    };
  }, [status, failureEpisode]);
  return showSaving;
}

type SaveStatusState = {
  label: string;
  labelWidth: string;
  announcement: string;
  failureEpisode: boolean;
  failureReason: string | undefined;
};

function useSaveStatus(
  options: Readonly<{
    status: DataPageSaving["status"];
    isDevelopment: boolean;
  }>,
): SaveStatusState {
  const { status, isDevelopment } = options;
  const { t } = useLingui();
  const online = useOnline();
  const platform = usePlatformInfo();
  const [announcement, setAnnouncement] = useState("");
  const hadFailure = useRef(false);
  const saved = isDevelopment
    ? t`Saved in this browser`
    : platform === "desktop"
      ? t`Saved on this computer`
      : t`Saved`;
  const noConnection = platform !== "desktop" && !online;
  const failed = status === "unsaved" || (noConnection && status !== "saved");
  const failureEpisode = failed || (hadFailure.current && status !== "saved");
  const failureReason = noConnection
    ? t`No connection`
    : platform === "desktop"
      ? undefined
      : t`Avandar did not answer`;
  const showSaving = useDelayedSaving({ status, failureEpisode });
  useEffect(() => {
    if (failureEpisode) {
      hadFailure.current = true;
      setAnnouncement(t`Not saved yet`);
    } else if (status === "saved" && hadFailure.current) {
      hadFailure.current = false;
      setAnnouncement(saved);
    } else {
      setAnnouncement("");
    }
  }, [failureEpisode, status, saved, t]);
  const label = failureEpisode
    ? t`Not saved yet`
    : showSaving
      ? t`Saving`
      : saved;
  const labelWidth = `${Math.max(saved.length, t`Not saved yet`.length, t`Saving`.length)}ch`;
  return { label, labelWidth, announcement, failureEpisode, failureReason };
}

/** Shows calm save progress and announces only a failure or its recovery. */
export function SaveStatus(): ReactNode {
  const { t } = useLingui();
  const { saving, isReadOnly, page } = useDataPageEditorSession();
  const reasonId = useId();
  const { label, labelWidth, announcement, failureEpisode, failureReason } =
    useSaveStatus({ status: saving.status, isDevelopment: page === undefined });
  if (isReadOnly || saving.status === "stale") {
    return null;
  }
  return (
    <Group gap="xs" wrap="nowrap">
      <Text
        fz={13}
        miw={labelWidth}
        c={
          failureEpisode
            ? "var(--mantine-color-text)"
            : "var(--mantine-color-neutral-palette-7)"
        }
        fw={failureEpisode ? 500 : 400}
      >
        {label}
      </Text>
      {failureEpisode ? (
        <>
          <Tooltip label={failureReason} disabled={failureReason === undefined}>
            <Button
              variant="subtle"
              color="neutral"
              size="compact-sm"
              aria-describedby={failureReason === undefined ? undefined : reasonId}
              onClick={() => {
                void saving.saveNow();
              }}
            >{t`Try again`}</Button>
          </Tooltip>
          {failureReason === undefined ? null : (
            <VisuallyHidden id={reasonId}>{failureReason}</VisuallyHidden>
          )}
        </>
      ) : null}
      <VisuallyHidden role="status" aria-live="polite">
        {announcement}
      </VisuallyHidden>
    </Group>
  );
}
