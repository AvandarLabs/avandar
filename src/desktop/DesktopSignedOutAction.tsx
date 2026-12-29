import { Trans } from "@lingui/react/macro";
import { Button, Stack, Text } from "@mantine/core";
import { IconExternalLink } from "@tabler/icons-react";
import { useState } from "react";
import css from "./DesktopStart.module.css";
import type { ReactNode } from "react";

/**
 * Renders the signed-out desktop action button and toggles an inline note
 * explaining that browser sign-in is not yet wired in this desktop build.
 *
 * Rendered by `DesktopStart` while the native session subsystem is not ready.
 */
export function DesktopSignedOutAction(): ReactNode {
  const [isBrowserNoteOpen, setIsBrowserNoteOpen] = useState(false);

  const onContinueClick = () => {
    setIsBrowserNoteOpen((wasOpen) => {
      return !wasOpen;
    });
  };

  return (
    <Stack gap="sm" align="flex-start">
      <Button
        type="button"
        variant="filled"
        color="primary"
        radius="sm"
        aria-expanded={isBrowserNoteOpen}
        leftSection={<IconExternalLink size={16} aria-hidden="true" />}
        onClick={onContinueClick}
      >
        <Trans>Continue in your browser</Trans>
      </Button>
      {isBrowserNoteOpen ? (
        <div role="status" aria-live="polite" className={css.browserNote}>
          <Text size="sm">
            <Trans>
              Browser sign-in is not available in this desktop build yet. Local
              readiness checks remain available below.
            </Trans>
          </Text>
        </div>
      ) : null}
    </Stack>
  );
}
