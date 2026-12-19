import { AssistantRuntimeProvider } from "@assistant-ui/react";
import { useAvandarChatRuntime } from "@/components/ChatPanel/useAvandarChatRuntime/useAvandarChatRuntime";
import type { ReactNode } from "react";

type Props = {
  children: ReactNode;
};

/**
 * Owns a single `useAvandarChatRuntime` instance inside
 * `AssistantRuntimeProvider`. Mount via `ChatSessionRuntimeProvider` keyed by
 * `buildChatSessionRuntimeKey` so switching sessions unmounts this scope.
 */
export function ChatSessionRuntimeScope({
  children,
}: Readonly<Props>): ReactNode {
  const runtime = useAvandarChatRuntime();
  return (
    <AssistantRuntimeProvider runtime={runtime}>
      {children}
    </AssistantRuntimeProvider>
  );
}
