import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  DataPageDraftClientApi,
  RefreshDraftWhileClosing,
} from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient.types";
import type { SaveDataPageResult } from "@/views/DataPageView/storage/DataPageStore.types";
import type { QueryClient } from "@tanstack/react-query";

/** Dependencies and identity of an open workspace draft. */
export type WorkspaceDataPageStoreOptions = {
  dataPageId: DataPage.Id;
  workspaceId: Workspace.Id;
  /** The authenticated account that opened this editor. */
  accountId: User.Id;
  queryClient: QueryClient;
  client?: Pick<
    DataPageDraftClientApi,
    "getDraft" | "saveDraft" | "saveDraftWhileClosing"
  > & { refreshDraftWhileClosing?: RefreshDraftWhileClosing };
  getCurrentAccountId?: () => Promise<User.Id | undefined>;
  getPageType?: () => Promise<DataPageType | undefined>;
};

/** Tracks attempts for the editor revision until a save resolves. */
export type PendingSave = {
  editorRevision: number;
  expectedRevision: number;
  unconfirmed: Map<string, DraftTypeEvidence[]>;
  acknowledged?: AcknowledgedDraftSave;
  closingReply?: Promise<void>;
};

/** The selected page type and content of a particular write. */
export type DraftSaveIdentity = {
  documentHash: string;
  selectedType: DataPageType;
};

/** The exact type transition associated with a save attempt. */
export type DraftSaveAttempt = DraftSaveIdentity & {
  requestedType: DataPageType | undefined;
  baseType: DataPageType | undefined;
};

/** A write acknowledgment tied to its resulting revision. */
export type AcknowledgedDraftSave = DraftSaveAttempt & { revision: number };

type DraftTypeEvidence = {
  selectedType: DataPageType;
  /**
   * Unknown when a save omits the type and the stored type could not be read.
   */
  expectedStoredType: DataPageType | undefined;
};

/** The last selected type sent and the known stored draft base. */
export type DraftTypeState = {
  lastSent: DataPageType;
  base?: { revision: number; pageType: DataPageType | undefined };
};

/** Prevents a write when its account cannot be confirmed. */
export type AccountFailure = Extract<
  SaveDataPageResult,
  { status: "failed" | "stale" }
>;

/** Tracks pending saves and protects their opening account. */
export type DraftStoreAccount = {
  getPending: (revision: number) => PendingSave;
  getAccountFailure: () => Promise<AccountFailure | undefined>;
  clearPending: () => void;
  canHandOff: () => boolean;
};

/** Shared dependencies and state for one workspace draft. */
export type DraftStoreResources = {
  dataPageId: DataPage.Id;
  accountId: User.Id;
  client: NonNullable<WorkspaceDataPageStoreOptions["client"]>;
  account: DraftStoreAccount;
  refreshLists: () => void;
  getPageType: NonNullable<WorkspaceDataPageStoreOptions["getPageType"]>;
  typeState: DraftTypeState;
};
