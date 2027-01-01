import { beginIntention } from "@avandar/utils";
import { z } from "zod";
import {
  isRichTextDocument,
  RICH_TEXT_SCHEMA_VERSION,
  richTextToPlainText,
} from "$/models/RichTextDocument/RichTextDocument";
import { LocalRecordCaches } from "@/clients/localRecords/LocalRecordCaches";
import { isSameStoredValue } from "@/components/ChatPanel/isSameStoredValue";
import type { RichTextDocument } from "$/models/RichTextDocument/RichTextDocument";
import type { LocalRecordAddress } from "@/clients/localRecords/LocalRecordCaches";
import type { Intention } from "@avandar/utils";

/**
 * Whose draft, for which case. Drafts are kept per member so two people
 * sharing a device never see each other's unsent updates.
 */
export type CaseActivityDraftScope = Readonly<{
  userId: string;
  workspaceId: string;
  individualId: string;
}>;

/**
 * What was sent when the member pressed **Post**. Sending exactly this again
 * after a lost answer creates no second comment.
 */
export type CaseActivityAttempt = {
  intention: Intention;
  body: RichTextDocument.T;
  /**
   * Holds the names that mentioned people had then. Do not compute it again
   * for a repeat: a renamed person would change what is sent.
   */
  bodyText: string;
  bodySchemaVersion: number;
};

/** A member's unsent update for a case, as it is kept on this device. */
export type StoredCaseActivityDraft = {
  document: RichTextDocument.T;
  /** The last attempt that is not known to have succeeded. */
  attempt?: CaseActivityAttempt;
};

const RichTextDocumentSchema = z.custom<RichTextDocument.T>(isRichTextDocument);

const AttemptSchema = z.object({
  intention: z.object({ operationId: z.uuid(), recordId: z.uuid() }),
  body: RichTextDocumentSchema,
  bodyText: z.string(),
  bodySchemaVersion: z.number(),
});

const StoredDraftSchema = z.object({
  document: RichTextDocumentSchema,
  // Without a readable attempt the text is still worth keeping.
  attempt: AttemptSchema.optional().catch(undefined),
});

/** The listeners of each member and case, by `_makeScopeKey`. */
const POSTED_LISTENERS = new Map<
  string,
  Set<(postedDocument: RichTextDocument.T) => void>
>();

function _makeScopeKey(scope: CaseActivityDraftScope): string {
  return JSON.stringify([scope.userId, scope.workspaceId, scope.individualId]);
}

function _getAddress(scope: CaseActivityDraftScope): LocalRecordAddress {
  const { userId, workspaceId, individualId } = scope;
  return {
    owner: { userId, workspaceId },
    kind: "CaseActivityDraft",
    rowId: individualId,
  };
}

function _parseDraft(stored: unknown): StoredCaseActivityDraft | undefined {
  // A device can still hold a draft that is only its document.
  if (isRichTextDocument(stored)) {
    return { document: stored };
  }
  const { data } = StoredDraftSchema.safeParse(stored);
  if (data === undefined) {
    return undefined;
  }
  const { document, attempt } = data;
  return attempt === undefined ? { document } : { document, attempt };
}

/**
 * The member's unsent update for a case on this device, if any. Wait until
 * the member's records are `ready` in `LocalRecordCaches`.
 */
export function loadCaseActivityDraft(
  scope: CaseActivityDraftScope,
): StoredCaseActivityDraft | undefined {
  return _parseDraft(LocalRecordCaches.read(_getAddress(scope)));
}

/** Forgets the member's unsent update for a case. */
export function clearCaseActivityDraft(scope: CaseActivityDraftScope): void {
  void LocalRecordCaches.remove(_getAddress(scope));
}

/**
 * Keeps the member's unsent update for a case on this device as they type, or
 * forgets it once the document has no text left. A draft that storage refuses
 * stays readable until the member leaves the workspace.
 *
 * An attempt stays beside newer text, because the member can undo back to the
 * text that was sent. Emptying the box ends the attempt, so the same words
 * written later are a new comment.
 */
export function saveCaseActivityDraft(
  scope: CaseActivityDraftScope,
  document: RichTextDocument.T,
): void {
  if (richTextToPlainText(document) === "") {
    clearCaseActivityDraft(scope);
    return;
  }
  void LocalRecordCaches.update(_getAddress(scope), (stored) => {
    return { ..._parseDraft(stored), document };
  });
}

function _makeAttempt(
  update: Readonly<{ document: RichTextDocument.T; bodyText: string }>,
): CaseActivityAttempt {
  return {
    intention: beginIntention(),
    body: update.document,
    bodyText: update.bodyText,
    bodySchemaVersion: RICH_TEXT_SCHEMA_VERSION,
  };
}

/**
 * Prepares an update for posting: what to send, kept on this device together
 * with the draft. The text that was sent last gets the same attempt again, so
 * it is posted once, also after a reload or from a box that was opened again.
 *
 * Wait for it before sending. It resolves also when storage refuses the
 * draft. Without a scope, so while nobody is signed in, nothing is kept.
 */
export async function beginCaseActivityAttempt(
  scope: CaseActivityDraftScope | undefined,
  update: Readonly<{ document: RichTextDocument.T; bodyText: string }>,
): Promise<CaseActivityAttempt> {
  if (scope === undefined) {
    return _makeAttempt(update);
  }
  const { document } = update;
  const earlier = loadCaseActivityDraft(scope)?.attempt;
  const attempt =
    earlier && isSameStoredValue({ left: earlier.body, right: document })
      ? earlier
      : _makeAttempt(update);
  await LocalRecordCaches.write(_getAddress(scope), { document, attempt });
  return attempt;
}

/**
 * Ends an attempt that succeeded. Forgets the case's draft if it still holds
 * the posted text, keeps a newer one, and then tells every open box of this
 * member and case what was posted. It also works after the member left the
 * workspace while the update was being posted.
 */
export async function clearPostedCaseActivityDraft(
  scope: CaseActivityDraftScope,
  posted: CaseActivityAttempt,
): Promise<void> {
  const address = _getAddress(scope);
  await Promise.all([
    LocalRecordCaches.remove(address, (stored) => {
      const draft = _parseDraft(stored);
      return (
        draft === undefined ||
        isSameStoredValue({ left: draft.document, right: posted.body })
      );
    }),
    LocalRecordCaches.update(address, (stored) => {
      const draft = _parseDraft(stored);
      const isPostedAttempt =
        draft?.attempt?.intention.operationId === posted.intention.operationId;
      return draft && isPostedAttempt
        ? { document: draft.document }
        : undefined;
    }),
  ]);
  POSTED_LISTENERS.get(_makeScopeKey(scope))?.forEach((onPosted) => {
    onPosted(posted.body);
  });
}

/**
 * Calls the listener with each update that this member posts to this case,
 * for example from a box that was closed before the answer came. An open box
 * uses it to drop text that is already posted. Returns the unsubscribe
 * function.
 */
export function subscribeToPostedCaseActivity(
  scope: CaseActivityDraftScope,
  onPosted: (postedDocument: RichTextDocument.T) => void,
): () => void {
  const scopeKey = _makeScopeKey(scope);
  const listeners = POSTED_LISTENERS.get(scopeKey) ?? new Set();
  POSTED_LISTENERS.set(scopeKey, listeners.add(onPosted));
  return () => {
    listeners.delete(onPosted);
    if (listeners.size === 0 && POSTED_LISTENERS.get(scopeKey) === listeners) {
      POSTED_LISTENERS.delete(scopeKey);
    }
  };
}
