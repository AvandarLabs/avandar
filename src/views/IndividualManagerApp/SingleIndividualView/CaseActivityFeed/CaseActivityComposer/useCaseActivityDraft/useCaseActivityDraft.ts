import { noop } from "@avandar/utils";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useLocalRecords } from "@/clients/localRecords/useLocalRecords";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { CaseActivityDraftStorage } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/CaseActivityDraftStorage/CaseActivityDraftStorage";
import { PostedCaseActivity } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/PostedCaseActivity/PostedCaseActivity";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { RichTextDocument } from "$/models/RichTextDocument/RichTextDocument";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { LocalRecordCacheStatus } from "@/clients/localRecords/createLocalRecordCache";
import type {
  CaseActivityAttempt,
  CaseActivityDraftScope,
} from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/CaseActivityDraftStorage/CaseActivityDraftStorage";

/** How long typing must pause before the draft is written. */
const SAVE_DELAY_MS = 300;

type PendingDraft = {
  scope: CaseActivityDraftScope;
  document: RichTextDocument.T;
};

type CaseActivityDraft = {
  /**
   * Whether the stored draft was read. Let the member write only when it is
   * `ready`: before that a missing draft is not known to be missing.
   */
  status: LocalRecordCacheStatus;
  /** Reads the stored draft again after a failure. */
  retry: () => void;
  initialDraft: RichTextDocument.T | undefined;
  /**
   * Writes the draft once typing pauses, or when the composer goes away. Does
   * nothing until the status is `ready`, so it never replaces an unread draft.
   */
  saveDraft: (document: RichTextDocument.T) => void;
  /**
   * Returns what to send for an update, after it is stored with the draft.
   * The same text gets the same attempt until a post of it succeeds.
   */
  beginAttempt: (
    update: Readonly<{ document: RichTextDocument.T; plainText: string }>,
  ) => Promise<CaseActivityAttempt>;
  /**
   * Returns a new attempt for the text of one whose comment was deleted or
   * refused, after it is stored with the draft.
   */
  replaceAttempt: (
    update: Readonly<{ replaced: CaseActivityAttempt; plainText: string }>,
  ) => Promise<CaseActivityAttempt>;
  /** Ends the attempt that was just posted, and forgets the posted text. */
  clearPostedDraft: (posted: CaseActivityAttempt) => void;
  /**
   * Calls the listener with each text that is posted for this member and
   * case, also from an earlier box. Keeps its identity until either changes.
   */
  subscribeToPosted: (
    onPosted: (postedDocument: RichTextDocument.T) => void,
  ) => () => void;
};

function _flushPendingDraft({
  timerRef,
  pendingDraftRef,
}: {
  timerRef: { current: number | undefined };
  pendingDraftRef: { current: PendingDraft | undefined };
}): void {
  window.clearTimeout(timerRef.current);
  const pendingDraft = pendingDraftRef.current;
  pendingDraftRef.current = undefined;
  if (pendingDraft) {
    CaseActivityDraftStorage.save(pendingDraft.scope, pendingDraft.document);
  }
}

function useDraftScope(
  options: Readonly<{
    userId: CaseActivityDraftScope["userId"] | undefined;
    workspaceId: Workspace.Id;
    individualId: Individual.Id;
  }>,
): CaseActivityDraftScope | undefined {
  const { userId, workspaceId, individualId } = options;
  return useMemo(() => {
    return userId === undefined
      ? undefined
      : { userId, workspaceId, individualId };
  }, [userId, workspaceId, individualId]);
}

/** The stored draft that a box opens with, once the records are `ready`. */
function useStoredDraft({
  scope,
  status,
}: Readonly<{
  scope: CaseActivityDraftScope | undefined;
  status: LocalRecordCacheStatus;
}>): RichTextDocument.T | undefined {
  const initialDraft = useMemo(() => {
    return scope === undefined || status !== "ready"
      ? undefined
      : CaseActivityDraftStorage.load(scope)?.document;
  }, [scope, status]);
  useEffect(
    function forgetEmptiedDraft() {
      if (scope !== undefined && status === "ready") {
        CaseActivityDraftStorage.forgetEmptied(scope);
      }
    },
    [scope, status],
  );
  return initialDraft;
}

/**
 * Holds what was typed until typing pauses. `flushDraft` writes it at once,
 * which also happens on a case switch and when the composer goes away.
 */
function usePendingDraft(scope: CaseActivityDraftScope | undefined): {
  scheduleSave: (pendingDraft: PendingDraft) => void;
  flushDraft: () => void;
} {
  // The pending draft carries its own scope, so a flush that runs after a
  // case switch still writes it to the case it was typed in.
  const pendingDraftRef = useRef<PendingDraft | undefined>(undefined);
  const timerRef = useRef<number | undefined>(undefined);

  const flushDraft = useMemo(() => {
    return () => {
      _flushPendingDraft({ timerRef, pendingDraftRef });
    };
  }, []);

  useEffect(() => {
    return flushDraft;
  }, [flushDraft, scope]);

  return {
    flushDraft,
    scheduleSave: (pendingDraft) => {
      pendingDraftRef.current = pendingDraft;
      window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(flushDraft, SAVE_DELAY_MS);
    },
  };
}

/**
 * The steps of one post. Beginning and ending an attempt first write what was
 * typed.
 */
function _makePostSteps({
  scope,
  flushDraft,
}: Readonly<{
  scope: CaseActivityDraftScope | undefined;
  flushDraft: () => void;
}>): Pick<
  CaseActivityDraft,
  "beginAttempt" | "replaceAttempt" | "clearPostedDraft"
> {
  return {
    beginAttempt: ({ document, plainText }) => {
      flushDraft();
      return CaseActivityDraftStorage.beginAttempt({
        scope,
        document,
        bodyText: plainText,
      });
    },
    replaceAttempt: ({ replaced, plainText }) => {
      return CaseActivityDraftStorage.replaceAttempt({
        scope,
        replaced,
        bodyText: plainText,
      });
    },
    clearPostedDraft: (posted) => {
      flushDraft();
      if (scope !== undefined) {
        void CaseActivityDraftStorage.clearPosted({ scope, posted });
      }
    },
  };
}

/**
 * The signed-in member's unsent update for a case on this device, saved as
 * they type. Without a signed-in member nothing is loaded or saved, and the
 * status is `ready`.
 */
export function useCaseActivityDraft(
  workspaceId: Workspace.Id,
  individualId: Individual.Id,
): CaseActivityDraft {
  const userId = useCurrentUser()?.id;
  const records = useLocalRecords({ workspaceId, userId: userId ?? "" });
  const status = userId === undefined ? "ready" : records.status;
  const scope = useDraftScope({ userId, workspaceId, individualId });
  const initialDraft = useStoredDraft({ scope, status });
  const { scheduleSave, flushDraft } = usePendingDraft(scope);

  const subscribeToPosted = useCallback<CaseActivityDraft["subscribeToPosted"]>(
    (onPosted) => {
      return scope === undefined
        ? noop
        : PostedCaseActivity.subscribe({ scope, onPosted });
    },
    [scope],
  );

  return {
    status,
    retry: records.retry,
    initialDraft,
    saveDraft: (document) => {
      if (scope === undefined || status !== "ready") {
        return;
      }
      scheduleSave({ scope, document });
    },
    ..._makePostSteps({ scope, flushDraft }),
    subscribeToPosted,
  };
}
