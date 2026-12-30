import { Tooltip } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Button, Group, Text, VisuallyHidden } from "@mantine/core";
import { useEffect, useId, useRef, useState } from "react";
import { usePlatformInfo } from "@/hooks/usePlatformInfo/usePlatformInfo";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { ReactNode } from "react";

/** Shows calm save progress and announces only a failure or its recovery. */
export function SaveStatus(): ReactNode {
  const { t } = useLingui();
  const { saving, isReadOnly, page } = useDataPageEditorSession();
  const platform = usePlatformInfo();
  const [online, setOnline] = useState(() => navigator.onLine);
  const [showSaving, setShowSaving] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const hadFailure = useRef(false);
  const reasonId = useId();
  const saved = page === undefined ? t`Saved in this browser` : platform === "desktop" ? t`Saved on this computer` : t`Saved`;
  const failed = saving.status === "unsaved" || (!online && saving.status !== "saved");
  const failureEpisode = failed || (hadFailure.current && saving.status !== "saved");
  const failureReason = !online ? t`No connection` : t`Avandar did not answer`;
  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);
  useEffect(() => {
    if (saving.status !== "saving" || failureEpisode) {
      setShowSaving(false);
      return undefined;
    }
    const timer = setTimeout(() => setShowSaving(true), 400);
    return () => clearTimeout(timer);
  }, [saving.status, failureEpisode]);
  useEffect(() => {
    if (failureEpisode) {
      hadFailure.current = true;
      setAnnouncement(t`Not saved yet`);
    } else if (saving.status === "saved" && hadFailure.current) {
      hadFailure.current = false;
      setAnnouncement(saved);
    } else {
      setAnnouncement("");
    }
  }, [failureEpisode, saving.status, saved, t]);
  if (isReadOnly || saving.status === "stale") {
    return null;
  }
  const label = failureEpisode ? t`Not saved yet` : showSaving ? t`Saving` : saved;
  return (
    <Group gap="xs" wrap="nowrap">
      <Text
        fz={13}
        miw={`${Math.max(saved.length, t`Not saved yet`.length, t`Saving`.length)}ch`}
        c={failureEpisode ? "var(--mantine-color-text)" : "var(--mantine-color-neutral-palette-7)"}
        fw={failureEpisode ? 500 : 400}
      >{label}</Text>
      {failureEpisode ? (
        <>
          <Tooltip label={failureReason}>
            <Button
              variant="subtle"
              color="neutral"
              size="compact-sm"
              aria-describedby={reasonId}
              onClick={() => { void saving.saveNow(); }}
            >{t`Try again`}</Button>
          </Tooltip>
          <VisuallyHidden id={reasonId}>{failureReason}</VisuallyHidden>
        </>
      ) : null}
      <VisuallyHidden role="status" aria-live="polite">{announcement}</VisuallyHidden>
    </Group>
  );
}
