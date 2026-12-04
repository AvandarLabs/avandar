import { AppShell as MantineAppShell } from "@mantine/core";
import { Outlet } from "@tanstack/react-router";
import { APP_SHELL_MAIN_ID } from "@/components/AppShell/AppShell.types";
import { ChatComposerOverlay } from "@/components/ChatPanel/ChatComposerOverlay/ChatComposerOverlay";
import { ChatPanel } from "@/components/ChatPanel/ChatPanel/ChatPanel";
import type { AppShellLayoutState } from "@/components/AppShell/useAppShellLayout";
import type { ReactNode } from "react";

type Props = {
  layout: AppShellLayoutState;
  showChatPanel: boolean;
  children?: ReactNode;
};

/** Renders AppShell Main and Aside slots with chat composer overlay. */
export function AppShellMainSlots({
  layout,
  showChatPanel,
  children = <Outlet />,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <MantineAppShell.Main
        id={APP_SHELL_MAIN_ID}
        py="0"
        ml={-16}
        mr={-16}
        mt={layout.mainOffsetTopPx}
        style={layout.mainStyle}
      >
        {layout.isChatComposerOpen ? (
          <ChatComposerOverlay onDismiss={layout.collapseComposer} />
        ) : null}
        {children}
      </MantineAppShell.Main>
      <MantineAppShell.Aside
        withBorder={false}
        p={0}
        bg="transparent"
        style={layout.asideStyle}
      >
        {showChatPanel && layout.isChatPanelAvailable ? <ChatPanel /> : null}
      </MantineAppShell.Aside>
    </>
  );
}
