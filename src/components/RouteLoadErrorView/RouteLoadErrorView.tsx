import { Callout } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Center } from "@mantine/core";
import { useEffect } from "react";
import { isSessionError } from "@/components/AppErrorBoundary/isSessionError";
import { AppUpdateWait } from "@/lib/offline/AppUpdateWait/AppUpdateWait";
import { isAppUpdatingError } from "@/lib/offline/isAppUpdatingError/isAppUpdatingError";
import { Logger } from "@/utils/Logger";
import type { MessageDescriptor } from "@lingui/core";
import type { ComponentType, ReactNode } from "react";

type Props = {
  error: unknown;
  title: MessageDescriptor;
  message: MessageDescriptor;
  calloutMaxWidth?: number;
  centerStyle?: "pane" | "full";
  Wrapper?: ComponentType<{ children: ReactNode }>;
};

/**
 * Displays a centered error callout when a route loader fails and logs the
 * underlying error once per error identity.
 *
 * Use via `createRouteLoadErrorComponent` in TanStack Router route modules.
 */
export function RouteLoadErrorView({
  error,
  title,
  message,
  calloutMaxWidth,
  centerStyle = "full",
  Wrapper,
}: Readonly<Props>): ReactNode {
  const { i18n } = useLingui();

  const sessionError = isSessionError(error);
  const appUpdatingError = isAppUpdatingError(error);
  useEffect(
    function reportRouteLoadError() {
      Logger.error(error);
      AppUpdateWait.reportError(error);
      if (!sessionError && !appUpdatingError) {
        void AppUpdateWait.checkForUpdate();
      }
    },
    [error, sessionError, appUpdatingError],
  );

  if (appUpdatingError) {
    return null;
  }

  const callout = (
    <Callout
      maw={calloutMaxWidth}
      title={i18n._(title)}
      message={i18n._(message)}
    />
  );

  if (Wrapper) {
    return <Wrapper>{callout}</Wrapper>;
  }

  const centerProps =
    centerStyle === "pane" ? { flex: 1, p: "lg" } : { h: "100%", px: "md" };

  return <Center {...centerProps}>{callout}</Center>;
}
