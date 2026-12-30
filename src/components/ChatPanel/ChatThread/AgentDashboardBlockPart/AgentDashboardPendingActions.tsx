import { Stack } from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import { AgentDashboardCardStore } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import { AgentDashboardChoice } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardChoice";
import { AgentDashboardPendingButtons } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardPendingButtons";
import { confirmAgentDashboardCard } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/confirmAgentDashboardCard/confirmAgentDashboardCard";
import { useDashboardEditBridge } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { AgentDashboardCardIdentity } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type {
  ConfirmCardEditorHandle,
  ConfirmCardEditorSnapshot,
} from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/confirmAgentDashboardCard/deliverConfirmedDashboardEdit";
import type { AgentDashboardCandidate } from "@/lib/agent/dataAgent/dashboards/getAgentDashboardTargetFromOptions";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { ReactNode } from "react";

function useIdentityValidity(identity: AgentDashboardCardIdentity): {
  mountedRef: React.MutableRefObject<boolean>;
  isCurrent: () => boolean;
} {
  const mountedRef = useRef(true);
  const latestIdentityRef = useRef(identity);
  latestIdentityRef.current = identity;
  useEffect(function trackMountedState() {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  return {
    mountedRef,
    isCurrent: () => {
      const latest = latestIdentityRef.current;
      return (
        mountedRef.current &&
        latest.workspaceId === identity.workspaceId &&
        latest.userId === identity.userId &&
        latest.sessionId === identity.sessionId
      );
    },
  };
}

function _makeEditorSnapshotFromState(
  state: Readonly<DashboardEditorAppState>,
): ConfirmCardEditorSnapshot {
  return {
    activeDashboardId: state.activeDashboardId,
    editorData: state.editorData,
    isDirty: state.hasUnsavedChanges,
  };
}

/** The open dashboard editor, as confirming a card reads and changes it. */
function useCardEditorHandle(): ConfirmCardEditorHandle {
  const editorState = DashboardEditorStateManager.useState();
  const dispatch = DashboardEditorStateManager.useDispatch();
  const bridge = useDashboardEditBridge();
  const editorStateRef = useRef(editorState);
  editorStateRef.current = editorState;
  return {
    ..._makeEditorSnapshotFromState(editorState),
    getLiveEditorState: () => {
      return _makeEditorSnapshotFromState(editorStateRef.current);
    },
    dispatch,
    bridge,
  };
}

/**
 * Confirms the selected dashboard card and exposes the busy flag while that
 * confirmation is in flight.
 */
function useConfirmCard(
  options: Readonly<{
    card: AgentDashboardBlockData;
    identity: AgentDashboardCardIdentity;
    dashboard: AgentDashboardCandidate | undefined;
  }>,
): { isBusy: boolean; confirm: () => Promise<void> } {
  const { card, identity, dashboard } = options;
  const editor = useCardEditorHandle();
  const [isBusy, setIsBusy] = useState(false);
  const isSubmittingRef = useRef(false);
  const { mountedRef, isCurrent } = useIdentityValidity(identity);

  const confirm = async (): Promise<void> => {
    if (dashboard === undefined || isSubmittingRef.current) {
      return;
    }
    isSubmittingRef.current = true;
    setIsBusy(true);
    try {
      await confirmAgentDashboardCard({
        card,
        dashboard,
        identity,
        isCurrent,
        editor,
      });
    } finally {
      isSubmittingRef.current = false;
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
