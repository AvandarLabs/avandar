import { isSameStoredValue } from "@/components/ChatPanel/isSameStoredValue";
import type { LocalRecordAddress } from "@/clients/localRecords/LocalRecordCaches";
import {
  isRichTextDocument,
  richTextToPlainText,
} from "$/models/RichTextDocument/RichTextDocument";
import { LocalRecordCaches } from "@/clients/localRecords/LocalRecordCaches";
import type { RichTextDocument } from "$/models/RichTextDocument/RichTextDocument";

/**
 * Whose draft, for which case. Drafts are kept per member so two people
 * sharing a device never see each other's unsent updates.
 */
export type CaseActivityDraftScope = Readonly<{
  userId: string;
  workspaceId: string;
  individualId: string;
}>;

function _getAddress(
  scope: CaseActivityDraftScope,
): LocalRecordAddress {
  const { userId, workspaceId, individualId } = scope;
  return {
    owner: { userId, workspaceId },
    kind: "CaseActivityDraft",
    rowId: individualId,
  };
}

/**
 * The member's unsent update for a case on this device, if any. Wait until
 * the member's records are `ready` in `LocalRecordCaches`.
 */
export function loadCaseActivityDraft(
  scope: CaseActivityDraftScope,
): RichTextDocument.T | undefined {
  const stored = LocalRecordCaches.read(_getAddress(scope));
  return isRichTextDocument(stored) ? stored : undefined;
}

/**
 * Keeps the member's unsent update for a case on this device, or forgets it
 * once the document has no text left. A draft that storage refuses stays
 * readable until the member leaves the workspace.
 */
export function saveCaseActivityDraft(
  scope: CaseActivityDraftScope,
  document: RichTextDocument.T,
): void {
  if (richTextToPlainText(document) === "") {
    clearCaseActivityDraft(scope);
    return;
  }
  void LocalRecordCaches.write(_getAddress(scope), document);
}

/** Forgets the member's unsent update for a case after it is posted. */
export function clearCaseActivityDraft(scope: CaseActivityDraftScope): void {
  void LocalRecordCaches.remove(_getAddress(scope));
}

/**
 * Forgets the case's draft only if it still holds `postedDocument`, so a
 * newer draft written after the post started survives. It also works after
 * the member left the workspace while the update was being posted.
 */
export function clearCaseActivityDraftIfUnchanged(
  scope: CaseActivityDraftScope,
  postedDocument: RichTextDocument.T,
): void {
  void LocalRecordCaches.remove(_getAddress(scope), (stored) => {
    return (
      !isRichTextDocument(stored) ||
      isSameStoredValue({ left: stored, right: postedDocument })
    );
  });
}
