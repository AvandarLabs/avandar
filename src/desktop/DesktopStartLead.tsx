import { Trans } from "@lingui/react/macro";
import { isDesktopSignInOffered } from "./isDesktopSignInOffered";
import type { ReactNode } from "react";

type Props = Readonly<Parameters<typeof isDesktopSignInOffered>[0]>;

/**
 * Says what the start surface is for. It asks for a sign-in only while the
 * window also offers one.
 *
 * Rendered by `DesktopStart`.
 */
export function DesktopStartLead({ account, snapshot }: Props): ReactNode {
  return isDesktopSignInOffered({ account, snapshot }) ? (
    <Trans>
      Sign in to open your workspaces, or check local desktop readiness below.
    </Trans>
  ) : (
    <Trans>Check local desktop readiness below.</Trans>
  );
}
