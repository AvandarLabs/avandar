import { omit } from "@avandar/utils";

/** Where an assistant message records its preceding user turn's consent. */
const DECISION_KEY = "hostedUserMessage";

type MessageMetadata = Readonly<{ custom?: Record<string, unknown> }>;

/**
 * The hosted-boundary consent outcome recorded on an assistant message for the
 * user message immediately before it. `excluded` omits both messages from
 * hosted payloads; `approved` keeps them, optionally substituting `text` when
 * the user accepted a suggestion instead of the original wording.
 */
export type HostedUserMessageDecision =
  | { status: "excluded" }
  | { status: "approved"; text?: string };

/** One thread entry retained for a hosted payload, with its resolved text. */
export type FilteredHostedThreadEntry<Message> = {
  message: Message;
  index: number;
  text: string;
  isRewritten: boolean;
};

type ThreadMessageLikeShape = Readonly<{
  role: string;
  metadata?: MessageMetadata;
}>;

type FilterMessagesOptions<Message extends ThreadMessageLikeShape> = {
  messages: readonly Message[];
  getText: (message: Message, index: number) => string;
  needsConsent?: (
    options: Readonly<{ message: Message; text: string; index: number }>,
  ) => boolean;
  latestUser?: Readonly<{
    index: number;
    decision?: HostedUserMessageDecision;
  }>;
};

function _getDecision(
  metadata: MessageMetadata | undefined,
): HostedUserMessageDecision | undefined {
  const raw = metadata?.custom?.[DECISION_KEY];
  if (typeof raw !== "object" || raw === null || !("status" in raw)) {
    return undefined;
  }
  if (raw.status === "excluded") {
    return { status: "excluded" };
  }
  if (raw.status === "approved") {
    if (!("text" in raw) || raw.text === undefined) {
      return { status: "approved" };
    }
    if (typeof raw.text === "string") {
      return { status: "approved", text: raw.text };
    }
  }
  return undefined;
}

function _getPairedAssistantIndex<Message extends ThreadMessageLikeShape>(
  options: Readonly<{ messages: readonly Message[]; index: number }>,
): number | undefined {
  return options.messages[options.index + 1]?.role === "assistant"
    ? options.index + 1
    : undefined;
}

function _markDecision<
  Result extends { metadata?: { custom?: Record<string, unknown> } },
>(result: Result, decision: Readonly<HostedUserMessageDecision>): Result {
  return {
    ...result,
    metadata: {
      ...result.metadata,
      custom: {
        ...result.metadata?.custom,
        [DECISION_KEY]: decision,
      },
    },
  };
}

function _removeDecision<
  Message extends { metadata?: { custom?: Record<string, unknown> } },
>(message: Message): Message {
  const custom = message.metadata?.custom;
  return custom && DECISION_KEY in custom
    ? {
        ...message,
        metadata: { ...message.metadata, custom: omit(custom, DECISION_KEY) },
      }
    : message;
}

function _filterUserEntry<Message extends ThreadMessageLikeShape>(
  options: Readonly<{
    config: Readonly<FilterMessagesOptions<Message>>;
    message: Message;
    index: number;
  }>,
): { entry?: FilteredHostedThreadEntry<Message>; skippedIndex?: number } {
  const { config, message, index } = options;
  const isLatest = config.latestUser?.index === index;
  const skippedIndex = isLatest
    ? undefined
    : _getPairedAssistantIndex({ messages: config.messages, index });
  const decision = isLatest
    ? config.latestUser?.decision
    : _getDecision(
        skippedIndex !== undefined
          ? config.messages[skippedIndex]?.metadata
          : undefined,
      );
  if (decision?.status === "excluded") {
    return { skippedIndex };
  }
  if (decision?.status === "approved") {
    const isRewritten = decision.text !== undefined;
    const text = decision.text ?? config.getText(message, index);
    return { entry: { message, index, text, isRewritten } };
  }
  const text = config.getText(message, index);
  if (!isLatest && config.needsConsent?.({ message, text, index })) {
    return { skippedIndex };
  }
  return { entry: { message, index, text, isRewritten: false } };
}

/**
 * Reads, writes, and applies the hosted user-message consent decision stored
 * on each turn's paired assistant message in `metadata.custom`.
 *
 * Read by the chat model adapter and `buildChatSessionTitleExcerpt` so denied,
 * unchecked consent-required, and rewritten turns stay consistent across live
 * turns, recaps, stored threads, and title requests without relying on UI
 * strings or an in-memory text blacklist.
 */
export const HostedUserMessage = {
  /** Metadata marking a turn's user message and reply excluded from hosting. */
  toExcludedMetadata: (): {
    custom: { [DECISION_KEY]: { status: "excluded" } };
  } => {
    return { custom: { [DECISION_KEY]: { status: "excluded" } } };
  },

  /** Returns `result` with a hosted-user-message decision merged in. */
  markDecision: _markDecision,

  /** Returns `message` without its decision, whether that is valid or not. */
  removeDecision: _removeDecision,

  /** Reads the validated hosted-user-message decision from message metadata. */
  getDecision: _getDecision,

  /** Whether message metadata marks the paired turn excluded from hosting. */
  isExcluded: (metadata: MessageMetadata | undefined): boolean => {
    return _getDecision(metadata)?.status === "excluded";
  },

  /**
   * Filters a raw thread before empty assistant messages are dropped, pairing
   * each user message with its immediately following assistant message so
   * excluded turns omit both and approved rewrites supply their approved text.
   */
  filterMessages: <Message extends ThreadMessageLikeShape>(
    options: Readonly<FilterMessagesOptions<Message>>,
  ): Array<FilteredHostedThreadEntry<Message>> => {
    return options.messages.reduce<{
      entries: Array<FilteredHostedThreadEntry<Message>>;
      skippedIndex: number | undefined;
    }>(
      (state, message, index) => {
        if (
          state.skippedIndex === index ||
          (message.role === "assistant" &&
            _getDecision(message.metadata)?.status === "excluded")
        ) {
          return { entries: state.entries, skippedIndex: undefined };
        }
        if (message.role === "user") {
          const outcome = _filterUserEntry({ config: options, message, index });
          if (outcome.entry) {
            state.entries.push(outcome.entry);
          }
          return { entries: state.entries, skippedIndex: outcome.skippedIndex };
        }
        state.entries.push({
          message,
          index,
          text: options.getText(message, index),
          isRewritten: false,
        });
        return { entries: state.entries, skippedIndex: undefined };
      },
      { entries: [], skippedIndex: undefined },
    ).entries;
  },
};
