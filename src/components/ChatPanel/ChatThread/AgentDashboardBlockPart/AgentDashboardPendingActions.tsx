import { propEq } from "@avandar/utils";
import { Stack } from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import { AgentDashboardCardStore } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import { AgentDashboardChoice } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardChoice";
import { AgentDashboardPendingButtons } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardPendingButtons";
import { confirmAgentDashboardCard } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/confirmAgentDashboardCard/confirmAgentDashboardCard";
import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { AgentDashboardCardIdentity } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type { AgentDashboardCandidate } from "@/lib/agent/dataAgent/dashboards/resolveAgentDashboardTarget";
import type { ReactNode } from "react";

function useLiveConfirmRefs(
  options: Readonly<{
    identity: AgentDashboardCardIdentity;
    editorState: ReturnType<typeof DashboardEditorStateManager.useState>;
  }>,
) {
  const isMountedRef = useRef(true);
  const liveIdentityRef = useRef(options.identity);
  liveIdentityRef.current = options.identity;
  const liveEditorStateRef = useRef(options.editorState);
  liveEditorStateRef.current = options.editorState;

  useEffect(function trackConfirmMountState() {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const makeIsCurrent = (
    started: Readonly<{
      identity: AgentDashboardCardIdentity;
      activeDashboardId: string | undefined;
    }>,
  ) => {
    return (): boolean => {
      return (
        isMountedRef.current &&
        liveIdentityRef.current.workspaceId === started.identity.workspaceId &&
        liveIdentityRef.current.userId === started.identity.userId &&
        liveIdentityRef.current.sessionId === started.identity.sessionId &&
        liveEditorStateRef.current.activeDashboardId ===
          started.activeDashboardId
      );
    };
  };

  return { isMountedRef, liveEditorStateRef, makeIsCurrent };
}

type EditorConfirmHandle = {
  activeDashboardId: string | undefined;
  editorData: ReturnType<
    typeof DashboardEditorStateManager.useState
  >["editorData"];
  hasUnsavedChanges: boolean;
  getLiveEditorState: () => {
    activeDashboardId: string | undefined;
    editorData: ReturnType<
      typeof DashboardEditorStateManager.useState
    >["editorData"];
    hasUnsavedChanges: boolean;
  };
  dispatch: ReturnType<typeof DashboardEditorStateManager.useDispatch>;
};

function _buildEditorConfirmHandle(options: {
  editorState: ReturnType<typeof DashboardEditorStateManager.useState>;
  liveEditorStateRef: {
    current: ReturnType<typeof DashboardEditorStateManager.useState>;
  };
  dispatch: ReturnType<typeof DashboardEditorStateManager.useDispatch>;
}): EditorConfirmHandle {
  const { editorState, liveEditorStateRef, dispatch } = options;
  return {
    activeDashboardId: editorState.activeDashboardId,
    editorData: editorState.editorData,
    hasUnsavedChanges: editorState.hasUnsavedChanges,
    getLiveEditorState: () => {
      return {
        activeDashboardId: liveEditorStateRef.current.activeDashboardId,
        editorData: liveEditorStateRef.current.editorData,
        hasUnsavedChanges: liveEditorStateRef.current.hasUnsavedChanges,
      };
    },
    dispatch,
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
  const editorState = DashboardEditorStateManager.useState();
  const dispatch = DashboardEditorStateManager.useDispatch();
  const [isBusy, setIsBusy] = useState(false);
  const isSubmittingRef = useRef(false);
  const { isMountedRef, liveEditorStateRef, makeIsCurrent } =
    useLiveConfirmRefs({ identity, editorState });

  const confirm = async (): Promise<void> => {
    if (dashboard === undefined || isSubmittingRef.current) {
      return;
    }
    isSubmittingRef.current = true;
    const editor = _buildEditorConfirmHandle({
      editorState,
      liveEditorStateRef,
      dispatch,
    });
    setIsBusy(true);
    try {
      await confirmAgentDashboardCard({
        card,
        dashboard,
        identity,
        editor,
        isCurrent: makeIsCurrent({
          identity,
          activeDashboardId: editor.activeDashboardId,
        }),
      });
    } finally {
      isSubmittingRef.current = false;
      if (isMountedRef.current) {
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
  const dashboard = card.candidates.find(propEq("id", pickedId));
  const { isBusy, confirm } = useConfirmCard({ card, identity, dashboard });
  const cancel = (): void => {
    AgentDashboardCardStore.setStatus(identity, card.cardId, {
      status: "cancelled",
      isReported: false,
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
