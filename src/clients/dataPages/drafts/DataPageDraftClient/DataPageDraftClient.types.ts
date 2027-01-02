import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Platform } from "$/platform/types/Platform.types";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { SqliteTransport } from "@avandar/clients";
import type {
  AuthChangeEvent,
  Session,
  Subscription,
} from "@supabase/supabase-js";

/** Stored draft metadata and untouched JSON for the page document reader. */
export type DataPageDraft = {
  dataPageId: DataPage.Id;
  document: unknown;
  revision: number;
  updatedAt: string;
  updatedBy: User.Id | undefined;
  /** Included when a recovery read requests the type with this revision. */
  pageType?: DataPageType;
};

/**
 * Identifies the live page, draft, or exact draft version a preview must
 * verify.
 */
type LivePreviewRowOptions = {
  dataPageId: DataPage.Id;
  expectedAccountId: User.Id;
  signal?: AbortSignal;
} & (
  | { target: "page" }
  | { target: "draft"; version?: Pick<DataPageDraft, "revision" | "updatedAt"> }
);

/**
 * Checks an account's current access to a preview row without reading its
 * contents.
 */
export type LivePreviewRowReader = (
  options: Readonly<LivePreviewRowOptions>,
) => Promise<boolean>;

/** Titles and save dates for an editor's workspace page list. */
export type DataPageDraftSummary = {
  dataPageId: DataPage.Id;
  title: string;
  revision: number;
  updatedAt: string;
};

/** The outcome of a draft write and its account check. */
export type SaveDraftResult =
  | { status: "saved"; revision: number }
  /** SQLite committed the revision. The editor must confirm its account. */
  | { status: "saved-awaiting-account"; revision: number }
  | { status: "stale" };

/** A draft save compares the revision loaded by its editor. Zero creates it. */
export type SaveDraftOptions = {
  dataPageId: DataPage.Id;
  document: DataPageDocument.T;
  expectedRevision: number;
  /** Updates the page type when supplied with the draft. */
  pageType?: DataPageType;
  /** Refuses delayed saves from an editor opened by a different account. */
  expectedAccountId?: User.Id;
};

/** The web editor can still receive the closing reply if it stays open. */
export type ClosingDraftOptions = SaveDraftOptions & {
  /**
   * Called synchronously for a queued web request. The promise gives the
   * saved revision, or undefined when the request cannot be confirmed.
   */
  onHandoff?: (reply: Promise<number | undefined>) => void;
};

/** Draft storage used by page editors on the web and desktop. */
export type DataPageDraftClientApi = {
  /** Undefined means no readable row. Request failures reject. */
  getDraft: (
    options: Readonly<{
      dataPageId: DataPage.Id;
      /** Reads the draft and its page type in the same query. */
      includePageType?: boolean;
      /** Binds the read to the account that opened the editor. */
      expectedAccountId?: User.Id;
    }>,
  ) => Promise<DataPageDraft | undefined>;
  /**
   * Confirms this account created the page locally, rather than mirroring it.
   */
  isCreatedLocally: (
    options: Readonly<{ dataPageId: DataPage.Id; expectedAccountId: User.Id }>,
  ) => Promise<boolean>;
  /** Checks for a readable draft without loading its document. */
  hasDraft: (
    options: Readonly<{ dataPageId: DataPage.Id }>,
  ) => Promise<boolean>;
  /** Reads the titles and dates of drafts editable in this workspace. */
  getDraftSummaries: (
    options: Readonly<{ workspaceId: Workspace.Id }>,
  ) => Promise<DataPageDraftSummary[]>;
  /** Saves only from the expected revision. Other failures reject. */
  saveDraft: (options: Readonly<SaveDraftOptions>) => Promise<SaveDraftResult>;
  /** Creates a private page and its first draft in one transaction. */
  createPage: (
    options: Readonly<{
      workspaceId: Workspace.Id;
      name: string;
      document: DataPageDocument.T;
      pageType?: DataPageType;
    }>,
  ) => Promise<DataPage.Id>;
  /** Copies content and publish settings atomically. Available on the web. */
  createPageCopy: (
    options: Readonly<{
      sourceDataPageId: DataPage.Id;
      name: string;
      document: DataPageDocument.T | undefined;
      pageType?: DataPageType;
      expectedAccountId?: User.Id;
    }>,
  ) => Promise<DataPage.Id>;
  /** Hands off a closing save. False means it could not be sent. */
  saveDraftWhileClosing: (options: Readonly<ClosingDraftOptions>) => boolean;
};

/** Platform boundaries injected into the draft client for transport tests. */
export type DataPageDraftClientDependencies = {
  getDbClient: () => AvaSupabaseDBClient;
  getApiUrl: () => string;
  getApiKey: () => string;
  fetch: typeof fetch;
  sqliteTransport: SqliteTransport;
  transaction: (request: {
    statements: Array<{ sql: string; params: unknown[] }>;
  }) => Promise<{ results: Array<{ changes: number }> }>;
  handoffTransaction: (
    request: Parameters<DataPageDraftClientDependencies["transaction"]>[0],
  ) => boolean;
  getCurrentSession: () => Promise<Session | undefined>;
  onAuthStateChange: (
    callback: (event: AuthChangeEvent, session: Session | null) => void,
  ) => Subscription;
  waitForPlatform: () => Promise<Platform>;
  isDesktop: () => boolean;
  isElectrobunPage: () => boolean;
  isDesktopAuthReady: () => boolean;
};
