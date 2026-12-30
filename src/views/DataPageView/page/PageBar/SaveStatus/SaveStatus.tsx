import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { useDataPageEditorSession } from "@/views/DataPageView/page/DataPageEditorSession";
import type { ReactNode } from "react";

/** Says whether what is on screen is stored. */
export function SaveStatus(): ReactNode {
  const { saving, isReadOnly } = useDataPageEditorSession();
  const { status } = saving;
  return isReadOnly ? null : (
    <Text
      size="sm"
      maw={380}
      role="status"
      c={
        status === "saved" || status === "saving"
          ? "var(--mantine-color-neutral-palette-7)"
          : "danger"
      }
    >
      {status === "saved" ? (
        <Trans>Saved in this browser</Trans>
      ) : status === "saving" ? (
        <Trans>Saving...</Trans>
      ) : status === "unsaved" ? (
        <Trans>Not saved. Trying again</Trans>
      ) : (
        <Trans>
          Not saved. This page was changed somewhere else. Copy anything you
          want to keep, then reload. Reloading loses your unsaved changes.
        </Trans>
      )}
    </Text>
  );
}
