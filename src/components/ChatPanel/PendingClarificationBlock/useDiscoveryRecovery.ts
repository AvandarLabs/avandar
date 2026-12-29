import { useThreadRuntime } from "@assistant-ui/react";
import { msg } from "@lingui/core/macro";
import { useCallback } from "react";
import { ClarificationAuditEntryClient } from "@/clients/privacy/ClarificationAuditEntryClient/ClarificationAuditEntryClient";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { useConversationI18n } from "@/components/ChatPanel/conversationLanguage/useConversationI18n";
import type { ChatClarifyRequestWithAudit } from "@/components/ChatPanel/chatClarify.types";
import type { ClarificationAuditEntry } from "@/models/privacy/ClarificationAuditEntry/ClarificationAuditEntry";

/**
 * Builds an action that abandons a failed query and requests another lookup,
 * paired with whether the conversation's language catalog is still loading.
 */
export function useDiscoveryRecovery(
  request: Readonly<ChatClarifyRequestWithAudit> | undefined,
): Readonly<{
  onRequestDifferentDiscovery: () => Promise<void>;
  isPending: boolean;
}> {
  const dispatch = ChatPanelStateManager.useDispatch();
  const runtime = useThreadRuntime();
  const { i18n: conversationI18n, isPending } = useConversationI18n();

  const onRequestDifferentDiscovery = useCallback(async () => {
    if (!request || isPending || runtime.getState().isRunning) {
      return;
    }
    dispatch.setPendingClarification(undefined);
    runtime?.append(
      conversationI18n._(
        msg`[The local discovery lookup failed. Try a different column or lookup query without asking me to select from the failed catalog.]`,
      ),
    );
    if (request.auditId) {
      await ClarificationAuditEntryClient.recordOutcome({
        id: request.auditId as ClarificationAuditEntry.Id,
        outcome: "cancelled",
      });
    }
  }, [conversationI18n, dispatch, isPending, request, runtime]);

  return { onRequestDifferentDiscovery, isPending };
}
