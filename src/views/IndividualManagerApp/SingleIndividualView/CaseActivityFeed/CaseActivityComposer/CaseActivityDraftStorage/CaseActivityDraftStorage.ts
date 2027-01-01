import { beginIntention, excludeUndefinedShallow } from "@avandar/utils";
import { z } from "zod";
import {
  isRichTextDocument,
  RICH_TEXT_SCHEMA_VERSION,
  richTextToPlainText,
} from "$/models/RichTextDocument/RichTextDocument";
import { LocalRecordCaches } from "@/clients/localRecords/LocalRecordCaches";
import { isSameStoredValue } from "@/lib/utils/objects/isSameStoredValue";
import { PostedCaseActivity } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/PostedCaseActivity/PostedCaseActivity";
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
  /**
   * The attempt that this one replaces, because its comment was deleted or
   * refused.
   */
  replacedOperationId?: string;
};

/**
 * A member's unsent update for a case, as it is kept on this device. Its
 * document has no text while the member has emptied the box after an attempt.
 */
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
  replacedOperationId: z.uuid().optional(),
});

const StoredDraftSchema = z.object({
  document: RichTextDocumentSchema,
  // Without a readable attempt the text is still worth keeping.
  attempt: AttemptSchema.optional().catch(undefined),
});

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
  return data && excludeUndefinedShallow(data);
}

function _loadDraft(
  scope: CaseActivityDraftScope,
): StoredCaseActivityDraft | undefined {
  return _parseDraft(LocalRecordCaches.read(_getAddress(scope)));
}

function _hasText(draft: StoredCaseActivityDraft): boolean {
  return richTextToPlainText(draft.document) !== "";
}

/**
 * Tells whether the member emptied the box. An update can have no text, for
 * example only a divider line, so what was sent last is never an emptied box.
 */
function _isEmptied(draft: StoredCaseActivityDraft): boolean {
  const { document, attempt } = draft;
  return (
    !_hasText(draft) &&
    !isSameStoredValue({ left: document, right: attempt?.body })
  );
}

function _isWorthKeeping(
  draft: StoredCaseActivityDraft | undefined,
): draft is StoredCaseActivityDraft {
  return (
    draft !== undefined && (draft.attempt !== undefined || _hasText(draft))
  );
}

/**
 * Changes the stored draft, or forgets it when neither text nor an attempt is
 * left. `change` runs again on its own result, which must not change it
 * further.
 */
async function _changeDraft({
  scope,
  change,
}: Readonly<{
  scope: CaseActivityDraftScope;
  change: (
    draft: StoredCaseActivityDraft | undefined,
  ) => StoredCaseActivityDraft | undefined;
}>): Promise<void> {
  const address = _getAddress(scope);
  await Promise.all([
    LocalRecordCaches.update(address, (stored) => {
      const draft = change(_parseDraft(stored));
      return _isWorthKeeping(draft) ? draft : undefined;
    }),
    LocalRecordCaches.remove(address, (stored) => {
      return !_isWorthKeeping(change(_parseDraft(stored)));
    }),
  ]);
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

/** A member's unsent case updates on this device, and what was sent of them. */
export const CaseActivityDraftStorage = {
  /**
   * The member's unsent update for a case on this device, if any. Wait until
   * the member's records are `ready` in `LocalRecordCaches`.
   */
  load: _loadDraft,

  /**
   * Keeps the member's unsent update for a case on this device as they type. A
   * draft that storage refuses stays readable until the member leaves the
   * workspace.
   *
   * An attempt stays beside newer text and beside an emptied box, because the
   * member can undo back to the text that was sent. Without an attempt, a
   * document that has no text left is forgotten. Call `forgetEmptied` when a
   * box opens, where undo cannot bring the text back.
   */
  save: (scope: CaseActivityDraftScope, document: RichTextDocument.T): void => {
    void _changeDraft({
      scope,
      change: (draft) => {
        return { ...draft, document };
      },
    });
  },

  /**
   * Forgets an emptied draft together with its attempt. Call it when a box
   * opens on the draft: the same words written from then on are a new comment.
   */
  forgetEmptied: (scope: CaseActivityDraftScope): void => {
    void LocalRecordCaches.remove(_getAddress(scope), (stored) => {
      const draft = _parseDraft(stored);
      return draft !== undefined && _isEmptied(draft);
    });
  },

  /**
   * Prepares an update for posting: what to send, kept on this device together
   * with the draft. The text that was sent last gets the same attempt again, so
   * it is posted once, also after a reload or from a box that was opened again.
   *
   * Wait for it before sending. It resolves also when storage refuses the
   * draft. Without a scope, so while nobody is signed in, nothing is kept.
   */
  beginAttempt: async ({
    scope,
    document,
    bodyText,
  }: Readonly<{
    scope: CaseActivityDraftScope | undefined;
    document: RichTextDocument.T;
    bodyText: string;
  }>): Promise<CaseActivityAttempt> => {
    if (scope === undefined) {
      return _makeAttempt({ document, bodyText });
    }
    const earlier = _loadDraft(scope)?.attempt;
    const attempt =
      earlier && isSameStoredValue({ left: earlier.body, right: document })
        ? earlier
        : _makeAttempt({ document, bodyText });
    await LocalRecordCaches.write(_getAddress(scope), { document, attempt });
    return attempt;
  },

  /**
   * Returns a new attempt for a text whose comment was stored by an earlier
   * send and deleted or refused since, so that the text becomes a new comment.
   * Keeps it on this device in place of the replaced one, beside the text that
   * the draft has now.
   */
  replaceAttempt: async ({
    scope,
    replaced,
    bodyText,
  }: Readonly<{
    scope: CaseActivityDraftScope | undefined;
    replaced: CaseActivityAttempt;
    bodyText: string;
  }>): Promise<CaseActivityAttempt> => {
    const attempt = {
      ..._makeAttempt({ document: replaced.body, bodyText }),
      replacedOperationId: replaced.intention.operationId,
    };
    if (scope === undefined) {
      return attempt;
    }
    const isReplacedAttempt = (candidate: CaseActivityAttempt | undefined) => {
      return (
        candidate?.intention.operationId === replaced.intention.operationId
      );
    };
    const stored = _loadDraft(scope)?.attempt;
    if (
      stored &&
      !isReplacedAttempt(stored) &&
      isSameStoredValue({ left: stored.body, right: replaced.body })
    ) {
      // Another box replaced the same attempt already.
      return stored;
    }
    await _changeDraft({
      scope,
      change: (draft) => {
        return draft && isReplacedAttempt(draft.attempt)
          ? { ...draft, attempt }
          : draft;
      },
    });
    return attempt;
  },

  /**
   * Ends an attempt that succeeded: tells every open box of this member and
   * case what was posted, forgets the posted text, and keeps newer text and a
   * later attempt. It also works after the member left the workspace while the
   * update was being posted.
   *
   * A second answer to the same attempt leaves the same words alone when the
   * member has written them again.
   */
  clearPosted: async ({
    scope,
    posted,
  }: Readonly<{
    scope: CaseActivityDraftScope;
    posted: CaseActivityAttempt;
  }>): Promise<void> => {
    const isFirstAnswer = PostedCaseActivity.add({ scope, attempt: posted });
    await _changeDraft({
      scope,
      change: (draft) => {
        const isPostedAttempt =
          draft?.attempt?.intention.operationId ===
          posted.intention.operationId;
        if (draft === undefined || (!isFirstAnswer && !isPostedAttempt)) {
          return draft;
        }
        const document: RichTextDocument.T = isSameStoredValue({
          left: draft.document,
          right: posted.body,
        })
          ? // What an empty box holds.
            { type: "doc", content: [{ type: "paragraph" }] }
          : draft.document;
        return isPostedAttempt ? { document } : { ...draft, document };
      },
    });
  },
};
