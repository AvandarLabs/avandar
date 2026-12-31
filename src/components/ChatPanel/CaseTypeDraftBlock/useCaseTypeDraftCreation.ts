import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useState } from "react";
import { flushSync } from "react-dom";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { ChatThreadStore } from "@/components/ChatPanel/ChatThreadStore/ChatThreadStore";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { applyCreatedCaseTypes } from "@/views/OntologyDesignerApp/applyCreatedCaseTypes/applyCreatedCaseTypes";
import { proposedCaseTypeToCreatedCaseType } from "@/views/OntologyDesignerApp/proposedCaseTypeToCreatedCaseType/proposedCaseTypeToCreatedCaseType";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatProposedCaseType } from "$/types/chat.types";

/** Removes a proposal that was created from the chat it came from. */
function _removeProposal(
  options: Readonly<{
    dispatch: ReturnType<typeof ChatPanelStateManager.useDispatch>;
    openChat: ReturnType<typeof ChatPanelStateManager.useState>["openChat"];
    proposedDraft: ChatProposedCaseType;
  }>,
): void {
  const { dispatch, openChat, proposedDraft } = options;
  // Leaving a chat stores its cards again. Render now, so that a chat which
  // is being left at this moment does so before its proposal is removed.
  flushSync(() => {
    dispatch.removeCreatedCaseTypeDraft({
      chat: openChat,
      draft: proposedDraft,
    });
  });
  if (openChat) {
    void ChatThreadStore.replaceCards({
      ...openChat,
      from: { pendingCaseTypeDraft: proposedDraft },
      to: {},
    });
  }
}

/**
 * Persists a reviewed draft through the same path the concept creator form
 * uses. `proposedDraft` is the proposal as the chat holds it, without the
 * user's edits.
 *
 * The proposal goes only once the insert succeeds, so a failure leaves the
 * user's edits recoverable. It goes from the chat that was open when the
 * creation started, whichever chat or person is there when it ends.
 */
export function useCaseTypeDraftCreation(
  options: Readonly<{
    workspaceId: Workspace.Id;
    proposedDraft: ChatProposedCaseType;
  }>,
): {
  isCreating: boolean;
  createCaseType: (draft: ChatProposedCaseType) => Promise<void>;
} {
  const { workspaceId, proposedDraft } = options;
  const dispatch = ChatPanelStateManager.useDispatch();
  const { openChat } = ChatPanelStateManager.useState();
  const [isCreating, setIsCreating] = useState(false);

  return {
    isCreating,
    createCaseType: async (draft) => {
      setIsCreating(true);
      try {
        await applyCreatedCaseTypes({
          caseTypes: [proposedCaseTypeToCreatedCaseType(draft)],
          workspaceId,
        });
        _removeProposal({ dispatch, openChat, proposedDraft });
        notifySuccess(i18n._(msg`Created ${draft.name}`));
      } catch {
        notifyError({
          title: i18n._(msg`Could not create that case type`),
        });
      } finally {
        setIsCreating(false);
      }
    },
  };
}
