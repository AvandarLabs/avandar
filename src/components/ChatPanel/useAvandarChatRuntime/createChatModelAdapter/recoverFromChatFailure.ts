import { isNetworkChatFailure } from "@/components/ChatPanel/useAvandarChatRuntime/isNetworkChatFailure";
import { offerOfflineChatFallback } from "@/components/ChatPanel/useAvandarChatRuntime/offerOfflineChatFallback";
import { resolveChatRuntimeMode } from "@/components/ChatPanel/useAvandarChatRuntime/resolveChatRuntimeMode/resolveChatRuntimeMode";
import { LocalChatModelStore } from "@/stores/LocalChatModelStore/LocalChatModelStore";
import type { ChatTurnProgressReporter } from "@/components/ChatPanel/ChatTurnProgress/createChatTurnProgressReporter/createChatTurnProgressReporter";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { ChatModelRunResult } from "@assistant-ui/react";

type FailureRecoveryOptions = Readonly<{
  error: unknown;
  signal: AbortSignal | undefined;
  isGenerationStale: () => boolean;
  copy: ChatRuntimeCopy;
  runOfflineTurn: () => Promise<ChatModelRunResult>;
  progress: ChatTurnProgressReporter | undefined;
}>;

/**
 * Handles a failed hosted turn for `chatModelTurnExecutors`: offers to
 * answer offline when the network failed and the offline models are here,
 * and otherwise throws the failure again.
 */
export async function recoverFromChatFailure(
  options: FailureRecoveryOptions,
): Promise<ChatModelRunResult> {
  const { error, signal, isGenerationStale, copy, progress } = options;
  if (signal?.aborted || isGenerationStale()) {
    return { content: [] };
  }
  const fallbackMode = resolveChatRuntimeMode({
    navigatorOnLine: navigator.onLine,
    isOfflineModeOn: false,
    isBundleDownloaded: LocalChatModelStore.isBundleDownloaded(),
    chatPostFailed: isNetworkChatFailure(error),
  });
  if (fallbackMode.kind === "offer_local_fallback") {
    progress?.setWaitingForUser(true);
    let accepted = false;
    try {
      accepted = await offerOfflineChatFallback({
        title: copy.fallbackTitle,
        message: copy.fallbackMessage,
        action: copy.fallbackAction,
        signal,
      });
    } finally {
      progress?.setWaitingForUser(false);
    }
    if (signal?.aborted || isGenerationStale()) {
      return { content: [] };
    }
    if (accepted) {
      return options.runOfflineTurn();
    }
  }
  throw error;
}
