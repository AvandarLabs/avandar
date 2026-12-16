import { ChatSessionIndexProvider } from "@/components/ChatPanel/ChatSessionProvider/ChatSessionIndexProvider";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import type { ReactNode } from "react";

type Props = {
  children: ReactNode;
};

/** Resolves the active workspace id and mounts `ChatSessionIndexProvider`. */
export function WorkspaceChatSessionProvider({
  children,
}: Readonly<Props>): ReactNode {
  const workspaceId = useCurrentWorkspace().id;
  return (
    <ChatSessionIndexProvider workspaceId={workspaceId}>
      {children}
    </ChatSessionIndexProvider>
  );
}
