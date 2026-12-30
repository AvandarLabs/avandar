import { Trans } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";

const DELAY_MS = 10_000;

/**
 * The second line of the live progress indicator, which appears once it has
 * been mounted for ten seconds. `AssistantProgressBody` mounts this. Give it
 * a `key` of the line above, so it starts over when that line changes.
 */
export function StillWorkingNote(): ReactNode {
  const [isShown, setIsShown] = useState(false);

  useEffect(function showAfterDelay() {
    const timeoutId = window.setTimeout(() => {
      setIsShown(true);
    }, DELAY_MS);
    return () => {
      window.clearTimeout(timeoutId);
    };
  }, []);

  return isShown ? (
    <Text size="xs" c="neutral.6">
      <Trans>Still working on this…</Trans>
    </Text>
  ) : null;
}
