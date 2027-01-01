import { CopyNeedsWebError } from "./CopyNeedsWebError";
import { DesktopDraftReads } from "./DesktopDraftReads";
import { DesktopDraftWrites } from "./DesktopDraftWrites";
import type { DataPage } from "$/models/DataPage/DataPage";
import type {
  DataPageDraftClientApi,
  DataPageDraftClientDependencies,
} from "./DataPageDraftClient.types";
import type { AuthChangeEvent } from "@supabase/supabase-js";

type DesktopDraftState = {
  pageAccounts: Map<DataPage.Id, string>;
  currentAccountId: string | undefined;
  accountGeneration: number;
  hasKnownAccount: boolean;
  subscribed: boolean;
};

type AccountRequest = {
  accountId: string | undefined;
  generation: number;
};

type OwnedRowRequest = {
  account: AccountRequest & { accountId: string };
  sql: string;
  params: unknown[];
};

/** Gives desktop draft reads and writes the account that began the request. */
export type DesktopDraftRequest = {
  scope: AccountRequest;
  dependencies: Readonly<DataPageDraftClientDependencies>;
  pageAccounts: Map<DataPage.Id, string>;
  getUserId: (request: Readonly<AccountRequest>) => Promise<string>;
  confirmSaveAccount: (request: Readonly<AccountRequest>) => Promise<boolean>;
  assertRequestAccount: (request: Readonly<AccountRequest>) => void;
  assertTransactionOwner: (results: ReadonlyArray<{ changes: number }>) => void;
  readOwnedRows: (
    options: Readonly<OwnedRowRequest>,
  ) => Promise<Array<Record<string, unknown>>>;
};

function _rememberAccount(
  options: Readonly<{
    state: DesktopDraftState;
    accountId: string | undefined;
    event?: AuthChangeEvent;
  }>,
): void {
  const { state } = options;
  // Desktop emits SIGNED_IN only on sign-in. It can invalidate a request
  // before the first session lookup has established an account.
  if (
    options.event === "SIGNED_OUT" ||
    ((state.hasKnownAccount || options.event === "SIGNED_IN") &&
      state.currentAccountId !== options.accountId)
  ) {
    state.accountGeneration += 1;
    state.pageAccounts.clear();
  }
  if (options.accountId !== undefined) {
    state.hasKnownAccount = true;
  }
  state.currentAccountId = options.accountId;
}

function _assertRequestAccount(
  options: Readonly<{
    state: DesktopDraftState;
    request: Readonly<AccountRequest>;
  }>,
): void {
  const { state, request } = options;
  if (
    request.generation !== state.accountGeneration ||
    (request.accountId !== undefined &&
      request.accountId !== state.currentAccountId)
  ) {
    throw new Error("The draft account changed during the request");
  }
}

async function _getUserId(
  options: Readonly<{
    state: DesktopDraftState;
    dependencies: Readonly<DataPageDraftClientDependencies>;
    request: Readonly<AccountRequest>;
  }>,
): Promise<string> {
  const { state, dependencies, request } = options;
  _assertRequestAccount({ state, request });
  const session = await dependencies.getCurrentSession();
  // A late lookup must not replace an account learned from a newer auth
  // event.
  _assertRequestAccount({ state, request });
  _rememberAccount({ state, accountId: session?.user.id });
  _assertRequestAccount({ state, request });
  if (session === undefined) {
    throw new Error("A signed-in account is required for draft requests");
  }
  return session.user.id;
}

async function _confirmSaveAccount(
  options: Parameters<typeof _getUserId>[0],
): Promise<boolean> {
  const { state, dependencies, request } = options;
  _assertRequestAccount({ state, request });
  const session = await dependencies.getCurrentSession().catch(() => {
    return undefined;
  });
  _assertRequestAccount({ state, request });
  if (!session) {
    state.pageAccounts.clear();
    return false;
  }
  _rememberAccount({ state, accountId: session.user.id });
  _assertRequestAccount({ state, request });
  return true;
}

function _assertTransactionOwner(
  options: Readonly<{
    state: DesktopDraftState;
    results: ReadonlyArray<{ changes: number }>;
  }>,
): void {
  const { state, results } = options;
  if (results[0]?.changes !== 1) {
    state.pageAccounts.clear();
    throw new Error("The local draft mirror belongs to another account");
  }
}

async function _readOwnedRows(
  params: Readonly<{
    state: DesktopDraftState;
    dependencies: Readonly<DataPageDraftClientDependencies>;
    options: Readonly<OwnedRowRequest>;
  }>,
): Promise<Array<Record<string, unknown>>> {
  const { state, dependencies, options } = params;
  _assertRequestAccount({ state, request: options.account });
  const { rows } = await dependencies.sqliteTransport.query({
    sql: options.sql,
    params: options.params,
  });
  _assertRequestAccount({ state, request: options.account });
  if (rows[0]?.draft_account_id !== options.account.accountId) {
    state.pageAccounts.clear();
    throw new Error("The local draft mirror belongs to another account");
  }
  await _getUserId({ state, dependencies, request: options.account });
  _assertRequestAccount({ state, request: options.account });
  return rows.filter((row) => {
    return row.data_page_id !== null;
  });
}

function _createDesktopRequest(
  options: Readonly<{
    state: DesktopDraftState;
    dependencies: Readonly<DataPageDraftClientDependencies>;
  }>,
): DesktopDraftRequest {
  const { state, dependencies } = options;
  if (!state.subscribed) {
    dependencies.onAuthStateChange((event, session) => {
      _rememberAccount({ state, accountId: session?.user.id, event });
    });
    state.subscribed = true;
  }
  return {
    scope: {
      accountId: state.currentAccountId,
      generation: state.accountGeneration,
    },
    dependencies,
    pageAccounts: state.pageAccounts,
    getUserId: (request) => {
      return _getUserId({ state, dependencies, request });
    },
    confirmSaveAccount: (request) => {
      return _confirmSaveAccount({ state, dependencies, request });
    },
    assertRequestAccount: (request) => {
      _assertRequestAccount({ state, request });
    },
    assertTransactionOwner: (results) => {
      _assertTransactionOwner({ state, results });
    },
    readOwnedRows: (request) => {
      return _readOwnedRows({ state, dependencies, options: request });
    },
  };
}

function _createRequestApi(
  config: Readonly<{
    state: DesktopDraftState;
    dependencies: Readonly<DataPageDraftClientDependencies>;
    saveDraftWhileClosing: DataPageDraftClientApi["saveDraftWhileClosing"];
  }>,
): DataPageDraftClientApi {
  const { state, dependencies, saveDraftWhileClosing } = config;
  const request = _createDesktopRequest({ state, dependencies });
  return {
    getDraft: (options) => {
      return DesktopDraftReads.getDraft({ request, options });
    },
    isCreatedLocally: (options) => {
      return DesktopDraftReads.isCreatedLocally({ request, options });
    },
    hasDraft: (options) => {
      return DesktopDraftReads.hasDraft({ request, options });
    },
    getLocalDrafts: () => {
      return DesktopDraftReads.getLocalDrafts({ request });
    },
    getDraftSummaries: (options) => {
      return DesktopDraftReads.getDraftSummaries({ request, options });
    },
    saveDraft: (options) => {
      return DesktopDraftWrites.saveDraft({ request, options });
    },
    createPage: (options) => {
      return DesktopDraftWrites.createPage({ request, options });
    },
    createPageCopy: async () => {
      throw new CopyNeedsWebError();
    },
    saveDraftWhileClosing,
  };
}

/** Creates draft access to the signed-in account's local SQLite mirror. */
export function createDesktopDrafts(
  dependencies: Readonly<DataPageDraftClientDependencies>,
): {
  createRequest: () => DataPageDraftClientApi;
  saveDraftWhileClosing: DataPageDraftClientApi["saveDraftWhileClosing"];
} {
  const state: DesktopDraftState = {
    pageAccounts: new Map(),
    currentAccountId: undefined,
    accountGeneration: 0,
    hasKnownAccount: false,
    subscribed: false,
  };
  const saveDraftWhileClosing: DataPageDraftClientApi["saveDraftWhileClosing"] =
    (options) => {
      return DesktopDraftWrites.handoffDraft({
        dependencies,
        pageAccounts: state.pageAccounts,
        options,
      });
    };
  return {
    createRequest: () => {
      return _createRequestApi({ state, dependencies, saveDraftWhileClosing });
    },
    saveDraftWhileClosing,
  };
}
