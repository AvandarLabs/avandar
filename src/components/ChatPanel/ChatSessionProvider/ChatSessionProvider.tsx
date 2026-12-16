import { useParams } from "@tanstack/react-router";
import { ChatSessionIndexProvider } from "@/components/ChatPanel/ChatSessionProvider/ChatSessionIndexProvider";
import { WorkspaceChatSessionProvider } from "@/components/ChatPanel/ChatSessionProvider/WorkspaceChatSessionProvider";
import type { ReactNode } from "react";

type Props = {
  children: ReactNode;
};

/**
 * Owns the workspace-user chat session index used by the panel and case
 * manager, including persistence-backed session mutations. Outside the
 * workspace route there is no workspace, so the index stays undefined.
 */
export function ChatSessionProvider({ children }: Readonly<Props>): ReactNode {
  const { workspaceSlug } = useParams({ strict: false });
  return workspaceSlug ? (
    <WorkspaceChatSessionProvider>{children}</WorkspaceChatSessionProvider>
  ) : (
    <ChatSessionIndexProvider workspaceId="">
      {children}
    </ChatSessionIndexProvider>
  );
}
