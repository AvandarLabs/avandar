import { useLingui } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";
import type { ReactNode } from "react";

type Props = Readonly<{
  /** Omit on the first page. */
  onBack?: () => void;

  /** The page's main action, on the right. */
  children: ReactNode;
}>;

/** A page's buttons: Back on the left, the page's main action on the right. */
export function FindLocationsFooter({ onBack, children }: Props): JSX.Element {
  const { t } = useLingui();
  return (
    <Group justify="flex-end" gap="xs" mt="xs">
      {onBack === undefined ? null : (
        <Button variant="default" me="auto" onClick={onBack}>
          {t`Back`}
        </Button>
      )}
      {children}
    </Group>
  );
}
