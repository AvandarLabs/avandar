import { Stack } from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import { AgentDataPageCardStore } from "@/components/ChatPanel/AgentDataPageCardStore/AgentDataPageCardStore";
import { AgentDataPageChoice } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageChoice";
import { AgentDataPagePendingButtons } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPagePendingButtons";
import { confirmAgentDataPageCard } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/confirmAgentDataPageCard/confirmAgentDataPageCard";
import { DataPageEditorStateManager } from "@/views/DataPagesApp/DataPageEditorStateManager/DataPageEditorStateManager";
import type { AgentDataPageCardIdentity } from "@/components/ChatPanel/AgentDataPageCardStore/AgentDataPageCardStore";
import type { AgentDataPageBlockData } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/AgentDataPageBlock";
import type { AgentDataPageCandidate } from "@/lib/agent/dataAgent/dataPages/resolveAgentDataPageTarget";
import type { ReactNode } from "react";

function useLiveConfirmRefs(
  options: Readonly<{
    identity: AgentDataPageCardIdentity;
    editorState: ReturnType<typeof DataPageEditorStateManager.useState>;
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
      identity: AgentDataPageCardIdentity;
      activeDataPageId: string | undefined;
    }>,
  ) => {
    return (): boolean => {
      return (
        isMountedRef.current &&
        liveIdentityRef.current.workspaceId === started.identity.workspaceId &&
        liveIdentityRef.current.userId === started.identity.userId &&
        liveIdentityRef.current.sessionId === started.identity.sessionId &&
        liveEditorStateRef.current.activeDataPageId ===
          started.activeDataPageId
      );
    };
  };

  return { isMountedRef, liveEditorStateRef, makeIsCurrent };
}

type EditorConfirmHandle = {
  activeDataPageId: string | undefined;
  editorData: ReturnType<
    typeof DataPageEditorStateManager.useState
  >["editorData"];
  hasUnsavedChanges: boolean;
  getLiveEditorState: () => {
    activeDataPageId: string | undefined;
    editorData: ReturnType<
      typeof DataPageEditorStateManager.useState
    >["editorData"];
    hasUnsavedChanges: boolean;
  };
  dispatch: ReturnType<typeof DataPageEditorStateManager.useDispatch>;
};

function _buildEditorConfirmHandle(options: {
  editorState: ReturnType<typeof DataPageEditorStateManager.useState>;
  liveEditorStateRef: {
    current: ReturnType<typeof DataPageEditorStateManager.useState>;
  };
  dispatch: ReturnType<typeof DataPageEditorStateManager.useDispatch>;
}): EditorConfirmHandle {
  const { editorState, liveEditorStateRef, dispatch } = options;
  return {
    activeDataPageId: editorState.activeDataPageId,
    editorData: editorState.editorData,
    hasUnsavedChanges: editorState.hasUnsavedChanges,
    getLiveEditorState: () => {
      return {
        activeDataPageId: liveEditorStateRef.current.activeDataPageId,
        editorData: liveEditorStateRef.current.editorData,
        hasUnsavedChanges: liveEditorStateRef.current.hasUnsavedChanges,
      };
    },
    dispatch,
  };
}

/**
 * Confirms the selected data page card and exposes the busy flag while that
 * confirmation is in flight.
 */
function useConfirmCard(
  options: Readonly<{
    card: AgentDataPageBlockData;
    identity: AgentDataPageCardIdentity;
    dataPage: AgentDataPageCandidate | undefined;
  }>,
): { isBusy: boolean; confirm: () => Promise<void> } {
  const { card, identity, dataPage } = options;
  const editorState = DataPageEditorStateManager.useState();
  const dispatch = DataPageEditorStateManager.useDispatch();
  const [isBusy, setIsBusy] = useState(false);
  const isSubmittingRef = useRef(false);
  const { isMountedRef, liveEditorStateRef, makeIsCurrent } =
    useLiveConfirmRefs({ identity, editorState });

  const confirm = async (): Promise<void> => {
    if (dataPage === undefined || isSubmittingRef.current) {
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
      await confirmAgentDataPageCard({
        card,
        dataPage,
        identity,
        editor,
        isCurrent: makeIsCurrent({
          identity,
          activeDataPageId: editor.activeDataPageId,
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

/** The target data page or a picker, then Confirm and Cancel. */
export function AgentDataPagePendingActions({
  card,
  identity,
}: {
  card: AgentDataPageBlockData;
  identity: AgentDataPageCardIdentity;
}): ReactNode {
  const [pickedId, setPickedId] = useState<string | undefined>(
    card.candidates.length === 1 ? card.candidates[0]!.id : undefined,
  );
  const dataPage = card.candidates.find((candidate) => {
    return candidate.id === pickedId;
  });
  const { isBusy, confirm } = useConfirmCard({ card, identity, dataPage });
  const cancel = (): void => {
    AgentDataPageCardStore.setStatus(identity, card.cardId, {
      status: "cancelled",
      isReported: false,
    });
  };
  return (
    <Stack gap="sm">
      <AgentDataPageChoice
        candidates={card.candidates}
        pickedId={pickedId}
        onPick={setPickedId}
      />
      <AgentDataPagePendingButtons
        canConfirm={dataPage !== undefined}
        isBusy={isBusy}
        onConfirm={() => {
          void confirm();
        }}
        onCancel={cancel}
      />
    </Stack>
  );
}
