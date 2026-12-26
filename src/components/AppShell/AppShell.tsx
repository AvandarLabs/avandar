import { AppShellContent } from "@/components/AppShell/AppShellContent";
import { AppShellStateManager } from "@/components/AppShell/AppShellStateManager";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import type { AppShellProps } from "@/components/AppShell/AppShell.types";

export { APP_SHELL_MAIN_ID } from "@/components/AppShell/AppShell.types";

type Props = AppShellProps;

/** Wraps the app shell content with AppShell and ChatPanel state providers. */
export function AppShell(props: Props): JSX.Element {
  return (
    <AppShellStateManager.Provider>
      <ChatPanelStateManager.Provider>
        <AppShellContent {...props} />
      </ChatPanelStateManager.Provider>
    </AppShellStateManager.Provider>
  );
}
