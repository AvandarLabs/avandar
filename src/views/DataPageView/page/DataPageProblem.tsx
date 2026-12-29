import { Trans } from "@lingui/react/macro";
import { Alert, Button, Stack, Text } from "@mantine/core";
import { IconAlertCircle } from "@tabler/icons-react";
import { SUPPORT_EMAIL } from "$/config/GlobalAppConfig";
import type { ReactNode } from "react";

type Props = {
  /** Loading failed, the page is from a newer version, or it is no page. */
  reason: "failed" | "newer" | "invalid";
  onRetry?: () => void;
};

/** Why a page cannot be edited, and what someone can do about it. */
export function DataPageProblem({ reason, onRetry }: Props): ReactNode {
  return (
    <Alert
      maw={560}
      color={reason === "newer" ? "info" : "danger"}
      icon={<IconAlertCircle size={20} />}
    >
      <Stack gap="sm" align="flex-start">
        <Text size="sm">
          {reason === "failed" ? (
            <Trans>This page couldn't be loaded.</Trans>
          ) : reason === "newer" ? (
            <Trans>
              This page was made with a newer version of Avandar. Reload to edit
              it.
            </Trans>
          ) : (
            <Trans>
              This page can't be opened because its saved copy can't be read.
              Nothing in it was changed. Email {SUPPORT_EMAIL} for help with it.
            </Trans>
          )}
        </Text>
        {reason === "newer" ? (
          <Button
            variant="default"
            size="compact-sm"
            onClick={() => {
              window.location.reload();
            }}
          >
            <Trans>Reload</Trans>
          </Button>
        ) : onRetry ? (
          <Button variant="default" size="compact-sm" onClick={onRetry}>
            <Trans>Try again</Trans>
          </Button>
        ) : null}
      </Stack>
    </Alert>
  );
}
