import type {
  DICTIONARY_SUGGESTIONS_PROMPT_ID,
  DictionarySuggestionsMessage,
  DictionarySuggestionsRequest,
} from "$/agent/dictionarySuggestions/dictionarySuggestionsPrompt";
import type { LocalChatModel } from "$/models/chat/LocalChatModel/LocalChatModel";
import type { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";

/**
 * Where dictionary suggestions run: the hosted model, the offline model on
 * this device, or nowhere (offline without the offline models).
 */
export type DictionarySuggestionModel = "online" | "on_device" | "unavailable";

/**
 * Why a code list's values cannot be sent for label suggestions: its columns
 * name people, a code is longer than a request may carry, or the list is too
 * long for the offline model's context window.
 */
export type LabelsBlockReason =
  | "personal"
  | "code_too_long"
  | "too_large_for_model";

/** Posts one request to the online suggestions route. */
export type PostDictionarySuggestions = (options: {
  route: "chat/:workspaceId/dictionary-suggestions/:promptId";
  pathParams: {
    workspaceId: string;
    promptId: typeof DICTIONARY_SUGGESTIONS_PROMPT_ID;
  };
  body: { request: DictionarySuggestionsRequest; ackToken: string };
}) => Promise<{ reply: string }>;

/** Runs one completion on the offline model. */
export type CompleteDictionarySuggestionsOnDevice = (request: {
  modelId: LocalChatModel.Id;
  messages: DictionarySuggestionsMessage[];
  maxTokens: number;
  temperature: number;
  jsonSchema: object;
}) => Promise<{ text: string }>;

/**
 * What the user's consent to send one request came to: an ack token the
 * route checks, a real no, an edit that rewrote the text the consent covers
 * (this request is skipped, and the user has not said no), or a yes that
 * left no token to send with (a technical failure, not a decision).
 */
export type DictionarySuggestionsApproval =
  | { type: "approved"; ackToken: string }
  | { type: "declined" }
  | { type: "edited" }
  | { type: "ack_missing" };

/**
 * One column of a meaning-match request that is not a dictionary entry,
 * such as a crosswalk's combined-dataset column or a layout's column: its
 * name, its type, and its profile when its values were read.
 */
export type DictionaryMatchColumn = {
  name: string;
  dataType: AvaDataType.T;
  profile: ColumnProfile.T | undefined;
};
