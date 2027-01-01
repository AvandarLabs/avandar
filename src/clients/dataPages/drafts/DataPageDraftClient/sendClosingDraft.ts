import type {
  ClosingDraftOptions,
  DataPageDraftClientDependencies,
} from "./DataPageDraftClient.types";
import type { WebDraftState } from "./webDrafts";

type ReadClosingReplyOptions = {
  response: Response;
  state: Pick<WebDraftState, "currentAccountId" | "accountGeneration">;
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
  state: Pick<WebDraftState, "currentAccountId" | "accountGeneration">;
  dependencies: Readonly<DataPageDraftClientDependencies>;
  draftOptions: Readonly<ClosingDraftOptions>;
  body: string;
  currentAccountId: string;
  accessToken: string;
};

/** Sends a keepalive save and checks its reply under the original account. */
export function sendClosingDraft(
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
