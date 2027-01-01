import { Trans } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { IconExternalLink } from "@tabler/icons-react";
import css from "./ContinueButton.module.css";
import type { ReactNode } from "react";

type Props = Readonly<{ isStarting: boolean; onClick: () => void }>;

/** Opens the sign-in page in the browser. */
export function ContinueButton({ isStarting, onClick }: Props): ReactNode {
  return (
    <Button
      type="button"
      variant="filled"
      color="primary"
      radius="sm"
      loading={isStarting}
      leftSection={<IconExternalLink size={16} aria-hidden="true" />}
      className={css.browserContinueButton}
      data-testid="browser-login-continue"
      onClick={onClick}
    >
      <Trans>Continue in your browser</Trans>
    </Button>
  );
}
