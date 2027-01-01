import { noop } from "@avandar/utils";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useLocalRecords } from "@/clients/localRecords/useLocalRecords";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import {
  beginCaseActivityAttempt,
  clearPostedCaseActivityDraft,
  forgetEmptiedCaseActivityDraft,
  loadCaseActivityDraft,
  replaceDeletedCaseActivityAttempt,
  saveCaseActivityDraft,
} from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/caseActivityDraftStorage";
import { PostedCaseActivity } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/PostedCaseActivity/PostedCaseActivity";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { RichTextDocument } from "$/models/RichTextDocument/RichTextDocument";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { LocalRecordCacheStatus } from "@/clients/localRecords/createLocalRecordCache";
import type {
  CaseActivityAttempt,
  CaseActivityDraftScope,
} from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/caseActivityDraftStorage";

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
    document: RichTextDocument.T,
    plainText: string,
  ) => Promise<CaseActivityAttempt>;
  /**
   * Returns a new attempt for the text of one whose comment was deleted,
   * after it is stored with the draft.
   */
  replaceDeletedAttempt: (
    deleted: CaseActivityAttempt,
    plainText: string,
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
    saveCaseActivityDraft(pendingDraft.scope, pendingDraft.document);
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
  const initialDraft = useMemo(() => {
    return scope === undefined || status !== "ready"
      ? undefined
      : loadCaseActivityDraft(scope)?.document;
  }, [scope, status]);
  useEffect(
    function forgetEmptiedDraft() {
      if (scope !== undefined && status === "ready") {
        forgetEmptiedCaseActivityDraft(scope);
      }
    },
    [scope, status],
  );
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

  const subscribeToPosted = useCallback<CaseActivityDraft["subscribeToPosted"]>(
    (onPosted) => {
      return scope === undefined
        ? noop
        : PostedCaseActivity.subscribe(scope, onPosted);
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
      pendingDraftRef.current = { scope, document };
      window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(flushDraft, SAVE_DELAY_MS);
    },
    beginAttempt: (document, plainText) => {
      flushDraft();
      return beginCaseActivityAttempt(scope, { document, bodyText: plainText });
    },
    replaceDeletedAttempt: (deleted, plainText) => {
      return replaceDeletedCaseActivityAttempt(scope, {
        deleted,
        bodyText: plainText,
      });
    },
    clearPostedDraft: (posted) => {
      flushDraft();
      if (scope !== undefined) {
        void clearPostedCaseActivityDraft(scope, posted);
      }
    },
    subscribeToPosted,
  };
}
