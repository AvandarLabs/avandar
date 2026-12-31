import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Stack, Text } from "@mantine/core";
import { IconExternalLink } from "@tabler/icons-react";
import { useEffect, useId, useRef } from "react";
import { AuthLayout } from "@/components/layouts/AuthLayout";
import { AuthFooter } from "@/components/layouts/AuthLayout/AuthFooter";
import type { ReactNode } from "react";

type Props = {
  /** The link that opens the desktop app with the finished sign-in. */
  returnLink: string;
};

/**
 * Leads a person back to the desktop app after they continued, also when the
 * browser did not open it by itself. Rendered by `ActiveDesktopRequest`.
 */
export function ApprovedDesktopRequest({
  returnLink,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const instructionsId = useId();
  const openLinkRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    // The button that had the focus is gone. This one is the next step, and a
    // screen reader reads the instructions with it.
    openLinkRef.current?.focus();
  }, []);

  return (
    <AuthLayout title={t`Finish in the Avandar app`} footer={<AuthFooter />}>
      <Stack>
        <Text id={instructionsId}>
          <Trans>
            Your browser may ask whether to open Avandar. Allow it to finish
            signing in.
          </Trans>
        </Text>
        <Button
          ref={openLinkRef}
          component="a"
          href={returnLink}
          fullWidth
          leftSection={<IconExternalLink size={16} aria-hidden="true" />}
          aria-describedby={instructionsId}
        >
          <Trans>Open Avandar</Trans>
        </Button>
        <Text size="sm">
          <Trans>
            If the app did not open, select Open Avandar. You can close this
            page once you are signed in to the app.
          </Trans>
        </Text>
      </Stack>
    </AuthLayout>
  );
}
