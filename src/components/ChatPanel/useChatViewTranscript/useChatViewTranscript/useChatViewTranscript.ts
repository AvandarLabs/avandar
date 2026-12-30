import { useThread, useThreadRuntime } from "@assistant-ui/react";
import { prop } from "@avandar/utils";
import { useRouterState } from "@tanstack/react-router";
import { useEffect, useMemo, useRef } from "react";
import { ChatViewEvent } from "@/components/ChatPanel/ChatViewEvent/ChatViewEvent";
import { useChatPageContext } from "@/components/ChatPanel/useChatPageContext";
import { makeLikeFromThreadMessage } from "@/components/ChatPanel/useChatViewTranscript/threadMessageHelpers/threadMessageHelpers";

/**
 * Keeps a hidden trailing view-change message in sync with the current page
 * snapshot.
 */
export function useChatViewTranscript(): void {
  const threadRuntime = useThreadRuntime();
  const isRunning = useThread(prop("isRunning"));
  const { app, openDatasetId, dashboardId } = useChatPageContext();
  const pathname = useRouterState({
    select: (state) => {
      return state.location.pathname;
    },
  });
  const snapshot = useMemo(() => {
    return ChatViewEvent.makeSnapshotFromPageContext({
      pageContext: { app, openDatasetId, dashboardId },
      route: pathname,
    });
  }, [pathname, app, openDatasetId, dashboardId]);
  const lastSyncedSnapshot = useRef<typeof snapshot>(undefined);

  useEffect(
    function syncViewEventIntoThread() {
      // A reset replaces Assistant UI's running message with a completed one.
      // Defer until idle so navigation cannot make a live turn look finished.
      if (isRunning || lastSyncedSnapshot.current === snapshot) {
        return;
      }
      lastSyncedSnapshot.current = snapshot;
      const current = threadRuntime
        .getState()
        .messages.map(makeLikeFromThreadMessage);
      const coalescedMessages = ChatViewEvent.applyToMessages({
        messages: current,
        snapshot,
      });
      if (JSON.stringify(current) === JSON.stringify(coalescedMessages)) {
        return;
      }
      threadRuntime.reset(coalescedMessages);
    },
    [isRunning, snapshot, threadRuntime],
  );
}
