import type { RichTextDocument } from "$/models/RichTextDocument/RichTextDocument";
import type {
  CaseActivityAttempt,
  CaseActivityDraftScope,
} from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/CaseActivityDraftStorage/CaseActivityDraftStorage";

type PostedListener = (postedDocument: RichTextDocument.T) => void;

/** The operation IDs of the attempts that were posted or replaced by one. */
const POSTED_OPERATION_IDS = new Set<string>();

/** The listeners of each member and case, by `_makeScopeKey`. */
const LISTENERS = new Map<string, Set<PostedListener>>();

function _makeScopeKey(scope: Readonly<CaseActivityDraftScope>): string {
  return JSON.stringify([scope.userId, scope.workspaceId, scope.individualId]);
}

/**
 * Remembers which attempts were posted since the page was loaded, and tells
 * the open boxes about them. One attempt can be sent from two boxes, when one
 * is closed during its post and the case is opened again.
 *
 * `CaseActivityDraftStorage.clearPosted` adds each posted attempt,
 * `usePostCaseComment` and `CaseActivityComposer` ask for them, and
 * `useCaseActivityDraft` subscribes its box.
 */
export const PostedCaseActivity = {
  /**
   * Remembers a posted attempt and tells every open box of this member and
   * case. Returns whether this is the first answer to the attempt. A later
   * answer tells nobody, because the member can already have written the same
   * words again.
   *
   * The attempt that this one replaced counts as posted too, so a box that
   * learns later that its comment was deleted or refused does not post the text
   * again.
   */
  add: ({
    scope,
    attempt,
  }: Readonly<{
    scope: CaseActivityDraftScope;
    attempt: CaseActivityAttempt;
  }>): boolean => {
    const { intention, replacedOperationId } = attempt;
    const { operationId } = intention;
    if (POSTED_OPERATION_IDS.has(operationId)) {
      return false;
    }
    POSTED_OPERATION_IDS.add(operationId);
    if (replacedOperationId !== undefined) {
      POSTED_OPERATION_IDS.add(replacedOperationId);
    }
    LISTENERS.get(_makeScopeKey(scope))?.forEach((onPosted) => {
      onPosted(attempt.body);
    });
    return true;
  },

  /** Tells whether an attempt or its replacement was posted, from any box. */
  has: (attempt: Readonly<CaseActivityAttempt>): boolean => {
    return POSTED_OPERATION_IDS.has(attempt.intention.operationId);
  },

  /**
   * Calls the listener with each text that this member posts to this case, so
   * that an open box can drop it. Returns the unsubscribe function.
   */
  subscribe: ({
    scope,
    onPosted,
  }: Readonly<{
    scope: CaseActivityDraftScope;
    onPosted: PostedListener;
  }>): (() => void) => {
    const scopeKey = _makeScopeKey(scope);
    const listeners = LISTENERS.get(scopeKey) ?? new Set();
    LISTENERS.set(scopeKey, listeners.add(onPosted));
    return () => {
      listeners.delete(onPosted);
      if (listeners.size === 0 && LISTENERS.get(scopeKey) === listeners) {
        LISTENERS.delete(scopeKey);
      }
    };
  },
};
