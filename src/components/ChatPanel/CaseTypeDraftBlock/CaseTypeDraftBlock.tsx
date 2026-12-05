import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { CaseTypeDraftCardContainer } from "./CaseTypeDraftCardContainer";

/** Renders the pending case type draft above the composer. */
export function CaseTypeDraftBlock(): React.ReactNode {
  const { pendingCaseTypeDraft } = ChatPanelStateManager.useState();
  return pendingCaseTypeDraft ? (
    <CaseTypeDraftCardContainer draft={pendingCaseTypeDraft} />
  ) : null;
}
