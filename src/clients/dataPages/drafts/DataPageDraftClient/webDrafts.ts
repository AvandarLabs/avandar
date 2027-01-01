import { WebDraftOperations } from "./WebDraftOperations";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type {
  ClosingDraftOptions,
  DataPageDraftClientApi,
  DataPageDraftClientDependencies,
  RefreshDraftWhileClosing,
} from "./DataPageDraftClient.types";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";

const MAX_BYTES_WHILE_CLOSING = 60_000;

/** Supplies a scoped Supabase client and token to the draft operations. */
export type PageRequest = {
  db: AvaSupabaseDBClient;
  accountId: string;
  accountGeneration: number;
  accessToken: string;
};

type WebDraftState = {
  lastAccessToken: string | undefined;
  currentAccountId: string | undefined;
  authGeneration: number;
  accountGeneration: number;
  hasKnownAccount: boolean;
  subscribed: boolean;
  pageAccounts: Map<DataPage.Id, string>;
};

/** Captures one request and verifies its account throughout the operation. */
export type RequestContext = {
  getRequest: () => Promise<PageRequest>;
  assertRequestAccount: (request: Readonly<PageRequest>) => void;
  rememberPageAccount: (
    options: Readonly<{
      dataPageId: DataPage.Id;
      request: Readonly<PageRequest>;
    }>,
  ) => void;
};

function _rememberSession(
  options: Readonly<{
    state: WebDraftState;
    session: Session | null;
    event?: AuthChangeEvent;
  }>,
): void {
  const { state, session, event } = options;
  // SIGNED_IN can arrive before INITIAL_SESSION. A pending request cannot
  // assume that the newly signed-in account was its original caller.
  if (
    event === "SIGNED_OUT" ||
    ((state.hasKnownAccount || event === "SIGNED_IN") &&
      state.currentAccountId !== session?.user.id)
  ) {
    state.accountGeneration += 1;
    state.pageAccounts.clear();
  }
  if (session !== null) {
    state.hasKnownAccount = true;
  }
  state.currentAccountId = session?.user.id;
  state.lastAccessToken = session?.access_token;
}

function _getDb(
  options: Readonly<{
    state: WebDraftState;
    dependencies: Readonly<DataPageDraftClientDependencies>;
  }>,
): AvaSupabaseDBClient {
  const { state, dependencies } = options;
  const db = dependencies.getDbClient();
  if (!state.subscribed) {
    db.auth.onAuthStateChange((event, session) => {
      state.authGeneration += 1;
      _rememberSession({ state, session, event });
    });
    state.subscribed = true;
  }
  return db;
}

async function _getPageRequest(
  options: Readonly<{
    state: WebDraftState;
    db: AvaSupabaseDBClient;
    startingAccountGeneration: number;
  }>,
): Promise<PageRequest> {
  const { state, db, startingAccountGeneration } = options;
  const generation = state.authGeneration;
  if (startingAccountGeneration !== state.accountGeneration) {
    throw new Error("The account changed during the draft request");
  }
  const {
    data: { session },
    error,
  } = await db.auth.getSession();
  if (error) {
    throw error;
  }
  if (generation !== state.authGeneration) {
    // Keep a token already refreshed for this account, but reject setup
    // that outlived the account even if it returns the new session.
    if (session === null || state.currentAccountId !== session.user.id) {
      throw new Error("The account changed during the draft request");
    }
  } else {
    _rememberSession({ state, session });
  }
  if (startingAccountGeneration !== state.accountGeneration) {
    throw new Error("The account changed during the draft request");
  }
  if (session === null) {
    throw new Error("A signed-in account is required for draft requests");
  }
  // Builders receive this token explicitly so a shared client's later
  // session change cannot send the document as another account.
  return {
    db,
    accountId: session.user.id,
    accountGeneration: state.accountGeneration,
    accessToken: state.lastAccessToken ?? session.access_token,
  };
}

function _assertRequestAccount(
  options: Readonly<{ state: WebDraftState; request: Readonly<PageRequest> }>,
): void {
  const { state, request } = options;
  if (
    request.accountId !== state.currentAccountId ||
    request.accountGeneration !== state.accountGeneration
  ) {
    throw new Error("The account changed during the draft request");
  }
}

function _rememberPageAccount(
  options: Readonly<{
    state: WebDraftState;
    dataPageId: DataPage.Id;
    request: Readonly<PageRequest>;
  }>,
): void {
  const { state, dataPageId, request } = options;
  _assertRequestAccount({ state, request });
  state.pageAccounts.set(dataPageId, request.accountId);
}

type ReadClosingReplyOptions = {
  response: Response;
  state: WebDraftState;
  currentAccountId: string;
  accountGeneration: number;
  expectedRevision: number;
  expectsReply: boolean;
};

async function _readClosingReply(
  options: ReadClosingReplyOptions,
): Promise<number | undefined> {
  const {
    response,
    state,
    currentAccountId,
    accountGeneration,
    expectedRevision,
    expectsReply,
  } = options;

  if (!response.ok || !expectsReply) {
    return undefined;
  }
  const revision: unknown = await response.json();
  if (
    state.currentAccountId !== currentAccountId ||
    state.accountGeneration !== accountGeneration ||
    typeof revision !== "number" ||
    revision !== expectedRevision + 1 ||
    !Number.isSafeInteger(revision)
  ) {
    return undefined;
  }
  return revision;
}

type SendClosingDraftOptions = {
  state: WebDraftState;
  dependencies: Readonly<DataPageDraftClientDependencies>;
  draftOptions: Readonly<ClosingDraftOptions>;
  body: string;
  currentAccountId: string;
  accessToken: string;
};

function _sendClosingDraft(
  options: SendClosingDraftOptions,
): Promise<number | undefined> {
  const { state, dependencies, draftOptions, currentAccountId } = options;
  const { accountGeneration } = state;
  const { expectedRevision, onHandoff } = draftOptions;
  return dependencies
    .fetch(
      `${dependencies.getApiUrl()}/rest/v1/rpc/rpc_data_pages__save_draft`,
      {
        method: "POST",
        keepalive: true,
        body: options.body,
        headers: {
          apikey: dependencies.getApiKey(),
          authorization: `Bearer ${options.accessToken}`,
          "content-type": "application/json",
        },
      },
    )
    .then((response) => {
      return _readClosingReply({
        response,
        state,
        currentAccountId,
        accountGeneration,
        expectedRevision,
        expectsReply: Boolean(onHandoff),
      });
    })
    .catch(() => {
      return undefined;
    });
}

function _handoffDraft(
  params: Readonly<{
    state: WebDraftState;
    dependencies: Readonly<DataPageDraftClientDependencies>;
    options: Readonly<ClosingDraftOptions>;
  }>,
): boolean {
  const { state, dependencies, options } = params;
  try {
    if (navigator.onLine === false) {
      return false;
    }
    const body = JSON.stringify(WebDraftOperations.getSaveArguments(options));
    if (
      state.lastAccessToken === undefined ||
      state.currentAccountId === undefined ||
      (options.expectedAccountId !== undefined &&
        options.expectedAccountId !== state.currentAccountId) ||
      state.pageAccounts.get(options.dataPageId) !== state.currentAccountId ||
      new Blob([body]).size > MAX_BYTES_WHILE_CLOSING
    ) {
      return false;
    }
    const reply = _sendClosingDraft({
      state,
      dependencies,
      body,
      draftOptions: options,
      currentAccountId: state.currentAccountId,
      accessToken: state.lastAccessToken,
    });
    options.onHandoff?.(reply);
    return true;
  } catch {
    return false;
  }
}

function _refreshDraftWhileClosing(
  params: Readonly<{
    state: WebDraftState;
    dependencies: Readonly<DataPageDraftClientDependencies>;
    options: Parameters<RefreshDraftWhileClosing>[0];
  }>,
): boolean {
  const { state, dependencies, options } = params;
  const { dataPageId, expectedAccountId } = options;
  const { lastAccessToken, currentAccountId, pageAccounts } = state;
  if (
    lastAccessToken === undefined ||
    currentAccountId !== expectedAccountId ||
    pageAccounts.get(dataPageId) !== expectedAccountId
  ) {
    return false;
  }
  try {
    const url = WebDraftOperations.getPreferredDraftUrl(
      dependencies.getApiUrl(),
      dataPageId,
    );
    void dependencies
      .fetch(url, {
        method: "GET",
        keepalive: true,
        headers: {
          apikey: dependencies.getApiKey(),
          authorization: `Bearer ${lastAccessToken}`,
          "accept-profile": "public",
        },
      })
      .catch(() => {
        // The confirmed revision still protects against an older offline copy.
      });
    return true;
  } catch {
    return false;
  }
}

function _createRequestContext(
  options: Readonly<{
    state: WebDraftState;
    dependencies: Readonly<DataPageDraftClientDependencies>;
  }>,
): RequestContext {
  const { state, dependencies } = options;
  const db = _getDb({ state, dependencies });
  const startingAccountGeneration = state.accountGeneration;
  return {
    getRequest: () => {
      return _getPageRequest({ state, db, startingAccountGeneration });
    },
    assertRequestAccount: (request) => {
      _assertRequestAccount({ state, request });
    },
    rememberPageAccount: (details) => {
      _rememberPageAccount({ state, ...details });
    },
  };
}

function _createRequestApi(
  config: Readonly<{
    state: WebDraftState;
    dependencies: Readonly<DataPageDraftClientDependencies>;
    saveDraftWhileClosing: DataPageDraftClientApi["saveDraftWhileClosing"];
  }>,
): DataPageDraftClientApi {
  const { state, dependencies, saveDraftWhileClosing } = config;
  const context = _createRequestContext({ state, dependencies });
  return {
    getDraft: (options) => {
      return WebDraftOperations.getDraft({ context, options });
    },
    hasDraft: (options) => {
      return WebDraftOperations.hasDraft({ context, options });
    },
    getLocalDrafts: () => {
      return WebDraftOperations.getLocalDrafts({ context });
    },
    getDraftSummaries: (options) => {
      return WebDraftOperations.getDraftSummaries({ context, options });
    },
    saveDraft: (options) => {
      return WebDraftOperations.saveDraft({ context, options });
    },
    createPage: (options) => {
      return WebDraftOperations.createPage({ context, options });
    },
    createPageCopy: (options) => {
      return WebDraftOperations.createPageCopy({ context, options });
    },
    isCreatedLocally: async () => {
      return false;
    },
    saveDraftWhileClosing,
  };
}

/** Creates GET reads and atomic RPC writes for the web draft client. */
export function createWebDrafts(
  dependencies: Readonly<DataPageDraftClientDependencies>,
): {
  createRequest: () => DataPageDraftClientApi;
  saveDraftWhileClosing: DataPageDraftClientApi["saveDraftWhileClosing"];
  refreshDraftWhileClosing: RefreshDraftWhileClosing;
} {
  const state: WebDraftState = {
    lastAccessToken: undefined,
    currentAccountId: undefined,
    authGeneration: 0,
    accountGeneration: 0,
    hasKnownAccount: false,
    subscribed: false,
    pageAccounts: new Map(),
  };
  const saveDraftWhileClosing: DataPageDraftClientApi["saveDraftWhileClosing"] =
    (options) => {
      return _handoffDraft({ state, dependencies, options });
    };
  return {
    createRequest: () => {
      return _createRequestApi({ state, dependencies, saveDraftWhileClosing });
    },
    saveDraftWhileClosing,
    refreshDraftWhileClosing: (options) => {
      return _refreshDraftWhileClosing({ state, dependencies, options });
    },
  };
}
