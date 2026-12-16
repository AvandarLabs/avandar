import { Callout } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Center } from "@mantine/core";
import { useEffect } from "react";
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

  useEffect(() => {
    Logger.error(error);
  }, [error]);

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

  if (centerStyle === "pane") {
    return (
      <Center flex={1} p="lg">
        {callout}
      </Center>
    );
  }

  return (
    <Center h="100%" px="md">
      {callout}
    </Center>
  );
}
