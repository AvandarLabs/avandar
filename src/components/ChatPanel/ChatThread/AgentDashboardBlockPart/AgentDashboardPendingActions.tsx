import { Stack } from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import { AgentDashboardCardStore } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import { AgentDashboardChoice } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardChoice";
import { AgentDashboardPendingButtons } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardPendingButtons";
import { confirmAgentDashboardCard } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/confirmAgentDashboardCard";
import { useDashboardEditBridge } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { AgentDashboardCardIdentity } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type { AgentDashboardCandidate } from "@/lib/agent/dataAgent/dashboards/resolveAgentDashboardTarget";
import type { ReactNode } from "react";

function _sameCardIdentity(options: {
  left: AgentDashboardCardIdentity;
  right: AgentDashboardCardIdentity;
}): boolean {
  const { left, right } = options;
  return (
    left.workspaceId === right.workspaceId &&
    left.userId === right.userId &&
    left.sessionId === right.sessionId
  );
}

function useIdentityValidity(identity: AgentDashboardCardIdentity): {
  mountedRef: React.MutableRefObject<boolean>;
  isCurrent: () => boolean;
} {
  const mountedRef = useRef(true);
  const latestIdentityRef = useRef(identity);
  latestIdentityRef.current = identity;
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  return {
    mountedRef,
    isCurrent: () => {
      return (
        mountedRef.current &&
        _sameCardIdentity({
          left: latestIdentityRef.current,
          right: identity,
        })
      );
    },
  };
}

/**
 * Confirms the card on the dashboard picked now. The editor's state is read
 * at render time, so the check sees the editor as the user clicks.
 */
function useConfirmCard(
  options: Readonly<{
    card: AgentDashboardBlockData;
    identity: AgentDashboardCardIdentity;
    dashboard: AgentDashboardCandidate | undefined;
  }>,
): { isBusy: boolean; confirm: () => Promise<void> } {
  const { card, identity, dashboard } = options;
  const editorState = DashboardEditorStateManager.useState();
  const dispatch = DashboardEditorStateManager.useDispatch();
  const bridge = useDashboardEditBridge();
  const [isBusy, setIsBusy] = useState(false);
  const { mountedRef, isCurrent } = useIdentityValidity(identity);
  const confirm = async (): Promise<void> => {
    if (dashboard === undefined || isBusy) {
      return;
    }
    setIsBusy(true);
    try {
      await confirmAgentDashboardCard({
        card,
        dashboard,
        identity,
        isCurrent,
        editor: {
          activeDashboardId: editorState.activeDashboardId,
          editorData: editorState.editorData,
          isDirty: editorState.hasUnsavedChanges,
          dispatch,
          bridge,
        },
      });
    } finally {
      if (mountedRef.current) {
        setIsBusy(false);
      }
    }
  };
  return { isBusy, confirm };
}

/** The target dashboard or a picker, then Confirm and Cancel. */
export function AgentDashboardPendingActions({
  card,
  identity,
}: {
  card: AgentDashboardBlockData;
  identity: AgentDashboardCardIdentity;
}): ReactNode {
  const [pickedId, setPickedId] = useState<string | undefined>(
    card.candidates.length === 1 ? card.candidates[0]!.id : undefined,
  );
  const dashboard = card.candidates.find((candidate) => {
    return candidate.id === pickedId;
  });
  const { isBusy, confirm } = useConfirmCard({ card, identity, dashboard });
  const cancel = (): void => {
    if (isBusy) {
      return;
    }
    AgentDashboardCardStore.setStatus(identity, card.cardId, {
      status: "cancelled",
      isReported: false,
      ...(card.proposal.kind === "rename"
        ? { operation: "rename" as const }
        : {}),
    });
  };
  return (
    <Stack gap="sm">
      <AgentDashboardChoice
        candidates={card.candidates}
        pickedId={pickedId}
        onPick={setPickedId}
      />
      <AgentDashboardPendingButtons
        canConfirm={dashboard !== undefined}
        isBusy={isBusy}
        onConfirm={() => {
          void confirm();
        }}
        onCancel={cancel}
      />
    </Stack>
  );
}
