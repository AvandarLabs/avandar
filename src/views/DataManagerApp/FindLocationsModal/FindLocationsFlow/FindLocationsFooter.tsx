import { useLingui } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";
import type { ReactNode } from "react";

type Props = Readonly<{
  /** Omit on the first page. */
  onBack?: () => void;

  /** Set while leaving the page would lose track of what it is doing. */
  isBackDisabled?: boolean;

  /** The page's main action, on the right. */
  children: ReactNode;
}>;

/** A page's buttons: Back on the left, the page's main action on the right. */
export function FindLocationsFooter(props: Props): JSX.Element {
  const { children, isBackDisabled = false, onBack } = props;
  const { t } = useLingui();
  return (
    <Group justify="flex-end" gap="xs" mt="xs">
      {onBack === undefined ? null : (
        <Button
          variant="default"
          me="auto"
          disabled={isBackDisabled}
          onClick={onBack}
        >
          {t`Back`}
        </Button>
      )}
      {children}
    </Group>
  );
}
