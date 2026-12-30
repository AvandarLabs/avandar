import { useThreadRuntime } from "@assistant-ui/react";
import { msg } from "@lingui/core/macro";
import { useCallback } from "react";
import { ClarificationAuditEntryClient } from "@/clients/privacy/ClarificationAuditEntryClient/ClarificationAuditEntryClient";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { useConversationI18n } from "@/components/ChatPanel/conversationLanguage/useConversationI18n/useConversationI18n";
import type { ChatClarifyRequestWithAudit } from "@/components/ChatPanel/chatClarify.types";
import type { ClarificationAuditEntry } from "@/models/privacy/ClarificationAuditEntry/ClarificationAuditEntry";

/**
 * Builds an action that abandons a failed query and requests another lookup.
 */
export function useDiscoveryRecovery(
  request: Readonly<ChatClarifyRequestWithAudit> | undefined,
): () => Promise<void> {
  const dispatch = ChatPanelStateManager.useDispatch();
  const runtime = useThreadRuntime();
  const conversationI18n = useConversationI18n();

  return useCallback(async () => {
    if (!request || runtime.getState().isRunning) {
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
  }, [conversationI18n, dispatch, request, runtime]);
}
