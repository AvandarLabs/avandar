import { Trans, useLingui } from "@lingui/react/macro";
import { Stack, Text, VisuallyHidden } from "@mantine/core";
import { AuthLayout } from "@/components/layouts/AuthLayout";
import { AuthFooter } from "@/components/layouts/AuthLayout/AuthFooter";
import type { ReactNode } from "react";

/**
 * Tells a person that this page cannot finish their sign-in and that they start
 * again from the desktop app. Rendered by `DesktopAuthorizeView` and
 * `ActiveDesktopRequest`. It names no cause, because the server gives one
 * answer for several.
 */
export function EndedDesktopRequest(): ReactNode {
  const { t } = useLingui();
  const title = t`This sign-in request has ended`;

  return (
    <AuthLayout title={title} footer={<AuthFooter />}>
      <Stack gap="sm" role="alert">
        {/* A screen reader announces the alert only, without the heading. */}
        <VisuallyHidden>{title}</VisuallyHidden>
        <Text>
          <Trans>A request works once and stays open for 10 minutes.</Trans>
        </Text>
        <Text>
          <Trans>
            Go back to the Avandar app. If you are not signed in there, start
            again from the app.
          </Trans>
        </Text>
      </Stack>
    </AuthLayout>
  );
}
