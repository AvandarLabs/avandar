import { Box, Stack } from "@mantine/core";
import { clsx } from "clsx";
import { useEffect } from "react";
import { ChatSessionsPlaceholder } from "@/components/ChatPanel/ChatPanel/ChatSessionsPlaceholder";
import { ChatPanelHeader } from "@/components/ChatPanel/ChatPanelHeader/ChatPanelHeader";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { useChatSessions } from "@/components/ChatPanel/ChatSessionProvider/useChatSessions";
import { ChatSessionStrip } from "@/components/ChatPanel/ChatThread/ChatSessionStrip/ChatSessionStrip";
import { ChatThread } from "@/components/ChatPanel/ChatThread/ChatThread";
import { ChatSessionRuntimeProvider } from "@/components/ChatPanel/useAvandarChatRuntime/ChatSessionRuntimeProvider/ChatSessionRuntimeProvider";
import { ChatViewTranscriptSync } from "@/components/ChatPanel/useChatViewTranscript/ChatViewTranscriptSync";
import { NuxOpenChatPanelEffect } from "@/components/Nux/NuxTour/useNuxOpenChatPanel/NuxOpenChatPanelEffect";
import css from "./ChatPanel.module.css";

// Somebody else's chats can load next. Their first render must not have the
// attachments and open cards of the chat before.
function useForgetChatWhileNoneIsLoaded(hasSessions: boolean): void {
  const dispatch = ChatPanelStateManager.useDispatch();
  useEffect(
    function forgetChatWhileNoneIsLoaded() {
      if (!hasSessions) {
        dispatch.clearChat();
      }
    },
    [dispatch, hasSessions],
  );
}

/**
 * The right-side chat panel ("Ask Avandar") rendered inside the AppShell's
 * Aside slot. Owns the Assistant UI runtime and renders the thread + composer.
 * Case Manager composer layout overlays a wider panel on the slate; the
 * AppShell column stays docked. When the user asks a data question on the
 * Data Explorer page, the runtime pushes the generated SQL to
 * `DataExplorerStateManager` so the query re-runs automatically.
 */
export function ChatPanel(): React.ReactNode {
  const dispatch = ChatPanelStateManager.useDispatch();
  const { layout } = ChatPanelStateManager.useState();
  const sessions = useChatSessions();
  useForgetChatWhileNoneIsLoaded(sessions !== undefined);

  return (
    <>
      <NuxOpenChatPanelEffect />
      <Box
        className={clsx(css.dock, layout === "composer" && css.dockComposer)}
        data-chat-layout={layout}
      >
        <Stack
          className={clsx(
            css.shell,
            layout === "composer" && css.shellComposer,
          )}
          gap={0}
        >
          <ChatPanelHeader
            onNewChatClick={sessions?.startDataSession}
            onClose={dispatch.close}
          >
            <ChatSessionStrip />
          </ChatPanelHeader>
          {sessions ? (
            <ChatSessionRuntimeProvider>
              <ChatViewTranscriptSync />
              <ChatThread />
            </ChatSessionRuntimeProvider>
          ) : (
            <ChatSessionsPlaceholder />
          )}
        </Stack>
      </Box>
    </>
  );
}
