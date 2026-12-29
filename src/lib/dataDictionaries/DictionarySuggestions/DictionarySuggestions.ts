import {
  buildDictionarySuggestionsMessages,
  DICTIONARY_SUGGESTIONS_PROMPT_ID,
  getDictionarySuggestionsJsonSchema,
  getDictionarySuggestionsMaxTokens,
  stringifyDictionarySuggestionsRequest,
} from "$/agent/dictionarySuggestions/dictionarySuggestionsPrompt";
import { LocalChatModel } from "$/models/chat/LocalChatModel/LocalChatModel";
import { resolveChatRuntimeMode } from "@/components/ChatPanel/useAvandarChatRuntime/resolveChatRuntimeMode/resolveChatRuntimeMode";
import { decideIfDataCanCrossBoundary } from "@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary";
import { PendingAcks } from "@/components/privacy/privacy-helpers/PendingAcks";
import {
  getLabelsBlockReason,
  makeDescribeRequestFromEntry,
  makeLabelsRequestFromCodeList,
  makeMatchesRequestFromColumns,
  makeMatchesRequestFromProposal,
} from "./dictionarySuggestionRequests";
import type { DictionarySuggestionsRequest } from "$/agent/dictionarySuggestions/dictionarySuggestionsPrompt";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  CompleteDictionarySuggestionsOnDevice,
  DictionarySuggestionModel,
  DictionarySuggestionsApproval,
  PostDictionarySuggestions,
} from "./DictionarySuggestions.types";
import { prop } from "@avandar/utils";

export type {
  CompleteDictionarySuggestionsOnDevice,
  DictionaryMatchColumn,
  DictionarySuggestionModel,
  DictionarySuggestionsApproval,
  LabelsBlockReason,
  PostDictionarySuggestions,
} from "./DictionarySuggestions.types";

function getModelFromRuntimeState(
  options: Readonly<{
    navigatorOnLine: boolean;
    isOfflineModeOn: boolean;
    isBundleDownloaded: boolean;
  }>,
): DictionarySuggestionModel {
  if (resolveChatRuntimeMode(options).kind === "local") {
    return "on_device";
  }
  return options.navigatorOnLine ? "online" : "unavailable";
}

async function approveRequest(
  options: Readonly<{
    request: DictionarySuggestionsRequest;
    workspaceId: Workspace.Id;
    userId: string;
    /** True once the user agreed to an earlier send in this flow. */
    isConsentConfirmed: boolean;
  }>,
): Promise<DictionarySuggestionsApproval> {
  const { request, workspaceId, userId } = options;
  const text = stringifyDictionarySuggestionsRequest(request);
  const columns =
    request.task === "matches" ? request.columns : [request.column];
  const consent = await decideIfDataCanCrossBoundary({
    text,
    values: columns.flatMap(prop("values")),
    sourceColumn: request.task === "matches" ? undefined : request.column.name,
    context: "dictionary_suggestions",
    workspaceId,
    userId,
    // The first send in a flow always asks, even when nothing looks personal.
    explicitConsentRequired: !options.isConsentConfirmed,
  });
  if (!consent.approved) {
    return { type: "declined" };
  }
  const owner = { workspaceId, userId, ackToken: consent.payload.ackToken };
  // Picking "Use suggestion" on a bias nudge rewrites the text, which would
  // change what was agreed to. Only the request as written counts as approved.
  if (consent.payload.text !== text) {
    if (consent.payload.text !== undefined) {
      await PendingAcks.consumeAckForText({
        ...owner,
        text: consent.payload.text,
      });
    }
    return { type: "edited" };
  }
  const ackToken = await PendingAcks.consumeAckForText({ ...owner, text });
  return ackToken === undefined
    ? { type: "ack_missing" }
    : { type: "approved", ackToken };
}

async function requestReply(
  options: Readonly<
    {
      workspaceId: string;
      request: DictionarySuggestionsRequest;
      post: PostDictionarySuggestions;
      completeOnDevice: CompleteDictionarySuggestionsOnDevice;
    } & ({ model: "on_device" } | { model: "online"; ackToken: string })
  >,
): Promise<string> {
  if (options.model === "on_device") {
    const completion = await options.completeOnDevice({
      modelId: LocalChatModel.OFFLINE_BUNDLE.answer,
      messages: buildDictionarySuggestionsMessages(options.request),
      maxTokens: getDictionarySuggestionsMaxTokens(options.request),
      temperature: 0,
      jsonSchema: getDictionarySuggestionsJsonSchema(options.request.task),
    });
    return completion.text;
  }
  const response = await options.post({
    route: "chat/:workspaceId/dictionary-suggestions/:promptId",
    pathParams: {
      workspaceId: options.workspaceId,
      promptId: DICTIONARY_SUGGESTIONS_PROMPT_ID,
    },
    body: { request: options.request, ackToken: options.ackToken },
  });
  return response.reply;
}

/**
 * AI suggestions for a dictionary being learned from datasets, online and
 * offline alike. Only column names, kinds, and the codes of short coded
 * columns are sent, never rows, and never the values of a column named
 * after a person or a contact detail. Online sends go through the chat's
 * consent gate first. Used by the create flow's Review, Label values, and
 * Describe columns steps, and by a crosswalk's Suggest matches.
 */
export const DictionarySuggestions = {
  /** Which model answers, the same way chat decides where a turn runs. */
  getModelFromRuntimeState,

  /**
   * Asks the user, through the chat's consent gate, to send one request
   * online, and returns the ack token the route checks. A decline is
   * `declined`. An edit that changes what was agreed to is `edited`: that
   * request is skipped, without a no on record. A yes that left no token is
   * `ack_missing`, which is a failure to retry, not a no.
   */
  approveRequest,

  /**
   * Runs one request on the given model and returns its raw reply. Online
   * it needs the ack token `approveRequest` returned.
   */
  requestReply,

  /**
   * The request for one code list's labels. Undefined when the list's
   * columns look like they identify people, so their values stay here, or
   * when it cannot fit where it will run: codes are never cut, so on device
   * a long list asks for nothing.
   */
  makeLabelsRequestFromCodeList,

  /**
   * Why a code list's labels cannot be asked for, or undefined when they
   * can. Lets the Label values step say which of the three it is.
   */
  getLabelsBlockReason,

  /**
   * The request for a description of one entry, with what the user already
   * wrote so the model improves on it. It names the entry's columns, kind,
   * and datasets, and sends its codes only for a coded column not named
   * after a person. It works for an entry with no value list.
   */
  makeDescribeRequestFromEntry,

  /**
   * The request for meaning matches across a proposal's entries. Undefined
   * when it holds fewer than two datasets, where no match could apply.
   * Cut to fit the model that will answer, codes first on device.
   */
  makeMatchesRequestFromProposal,

  /**
   * The request for meaning matches across columns that are not dictionary
   * entries, such as a crosswalk's: names always, codes only for a coded
   * column not named after a person, cut to fit the model that will answer.
   * Undefined when fewer than two columns are left.
   */
  makeMatchesRequestFromColumns,
};
