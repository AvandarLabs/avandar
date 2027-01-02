import { isDesktop } from "$/platform/isDesktop";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { UserClient } from "@/clients/UserClient";
import { DataPageDraftClient } from "./DataPageDraftClient/DataPageDraftClient";
import {
  canReadLiveDataPage,
  hasLiveDataPageAuthorGrant,
} from "./hasLiveDataPageDraftGrant";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { DataPageDraft } from "./DataPageDraftClient/DataPageDraftClient";

type ReadOptions = {
  dataPageId: DataPage.Id;
  expectedAccountId: User.Id;
  signal: AbortSignal;
};

/** Which part of the page an account can open at the preview address. */
export type DataPageDraftPreview =
  | { kind: "not-found" }
  | { kind: "no-draft"; canEdit: boolean }
  | { kind: "draft"; draft: DataPageDraft; canEdit: boolean };

function _canEdit(dataPageId: DataPage.Id): Promise<boolean> {
  return UserClient.canAccessResource({
    resourceType: "data_page",
    resourceId: dataPageId,
    minRole: "editor",
  });
}

async function _assertDesktopAccount(
  options: Readonly<ReadOptions>,
): Promise<void> {
  const { expectedAccountId, signal } = options;
  if ((await AuthClient.getCurrentSession())?.user.id !== expectedAccountId) {
    throw new Error("The account changed during the draft authorization check");
  }
  signal.throwIfAborted();
}

async function _readDesktop(
  options: Readonly<ReadOptions>,
): Promise<DataPageDraftPreview> {
  const { dataPageId, expectedAccountId } = options;
  await _assertDesktopAccount(options);
  const canReadPage = await canReadLiveDataPage(dataPageId);
  await _assertDesktopAccount(options);
  if (!canReadPage) {
    return { kind: "not-found" };
  }

  const [canEdit, hasGrant] = await Promise.all([
    _canEdit(dataPageId),
    hasLiveDataPageAuthorGrant(dataPageId),
  ]);
  await _assertDesktopAccount(options);
  if (!canEdit || !hasGrant) {
    return { kind: "no-draft", canEdit };
  }

  const draft = await DataPageDraftClient.getDraft({
    dataPageId,
    expectedAccountId,
  });
  await _assertDesktopAccount(options);
  return draft
    ? { kind: "draft", draft, canEdit }
    : { kind: "no-draft", canEdit };
}

async function _readWebWithoutDraft({
  options,
  canEdit,
}: Readonly<{
  options: Readonly<ReadOptions>;
  canEdit?: boolean;
}>): Promise<DataPageDraftPreview> {
  const canReadPage = await DataPageDraftClient.hasLivePreviewRow({
    ...options,
    target: "page",
  });
  if (!canReadPage) {
    return { kind: "not-found" };
  }
  return {
    kind: "no-draft",
    canEdit: canEdit ?? (await _canEdit(options.dataPageId)),
  };
}

async function _readWeb(
  options: Readonly<ReadOptions>,
): Promise<DataPageDraftPreview> {
  const { dataPageId, expectedAccountId, signal } = options;
  const target = { ...options, target: "draft" } as const;
  if (!(await DataPageDraftClient.hasLivePreviewRow(target))) {
    return _readWebWithoutDraft({ options });
  }

  const canEdit = await _canEdit(dataPageId);
  signal.throwIfAborted();
  const draft = await DataPageDraftClient.getDraft({
    dataPageId,
    expectedAccountId,
  });
  signal.throwIfAborted();
  // Each save advances revision and sets updated_at. Verify the candidate
  // after the document read in case it changed or the GET came from the cache.
  if (draft?.dataPageId === dataPageId) {
    const isCurrent = await DataPageDraftClient.hasLivePreviewRow({
      ...target,
      version: { revision: draft.revision, updatedAt: draft.updatedAt },
    });
    if (isCurrent) {
      return { kind: "draft", draft, canEdit };
    }
  }

  if (await DataPageDraftClient.hasLivePreviewRow(target)) {
    throw new Error("The current draft could not be loaded");
  }
  return _readWebWithoutDraft({ options, canEdit });
}

/**
 * Verifies live access and reads the preview available to its opening account.
 */
export function readDataPageDraftPreview(
  options: Readonly<ReadOptions>,
): Promise<DataPageDraftPreview> {
  return isDesktop() ? _readDesktop(options) : _readWeb(options);
}
