type ChatTitleMessage = { role: "system" | "user"; content: string };

/**
 * The title prompts the chat edge function serves. An older one stays here
 * while a browser tab that asks for it can still be open.
 */
export const CHAT_TITLE_PROMPT_IDS = [
  "chat-title-v1",
  "chat-title-v2",
] as const;

type ChatTitlePromptId = (typeof CHAT_TITLE_PROMPT_IDS)[number];

/** The title prompt the app asks for. */
export const CHAT_TITLE_PROMPT_ID = "chat-title-v2";

const TITLE_LIMIT = 80;

/**
 * How each title prompt picks the title's language, and what it asks for when
 * a chat has no topic. A placeholder shown to the model can pull the title
 * into the app's language, so only v1 shows it.
 */
const TITLE_LANGUAGE: Record<
  ChatTitlePromptId,
  Readonly<{
    rule: string;
    localeLabel: string;
    noTopicRule: string;
    showsPlaceholder: boolean;
  }>
> = {
  "chat-title-v1": {
    rule: "Reply with a short noun phrase in the requested locale.",
    localeLabel: "Locale",
    noTopicRule:
      "If the excerpt has no topic, reply with the placeholder exactly as it is written.",
    showsPlaceholder: true,
  },
  "chat-title-v2": {
    rule: "Reply with a short noun phrase in the language the user line of the excerpt is written in. Use the fallback locale only when there is no user line or its language is unclear.",
    localeLabel: "Fallback locale",
    noTopicRule: "If the excerpt has no topic, reply with nothing.",
    showsPlaceholder: false,
  },
};

/** Reports whether a title prompt id is served by the chat edge function. */
export function isChatTitlePromptId(value: string): value is ChatTitlePromptId {
  return (CHAT_TITLE_PROMPT_IDS as readonly string[]).includes(value);
}

/** Builds the model messages used to name a chat from its excerpt. */
export function buildChatTitleMessages(
  options: Readonly<{
    excerpt: string;
    locale: string;
    placeholder: string;
    promptId: ChatTitlePromptId;
  }>,
): ChatTitleMessage[] {
  const { rule, localeLabel, noTopicRule, showsPlaceholder } =
    TITLE_LANGUAGE[options.promptId];
  return [
    {
      role: "system",
      content: [
        "You name one chat for a tab.",
        rule,
        "No quotes, no period, and no explanation.",
        noTopicRule,
      ].join(" "),
    },
    {
      role: "user",
      content: [
        `${localeLabel}: ${options.locale}`,
        ...(showsPlaceholder ? [`Placeholder: ${options.placeholder}`] : []),
        "Excerpt:",
        options.excerpt,
      ].join("\n"),
    },
  ];
}

/** Returns a usable title from a model reply, or undefined as a fallback. */
export function parseChatTitleReply(
  reply: string,
  placeholder: string,
): string | undefined {
  const firstLine = reply.trim().split("\n")[0]?.trim() ?? "";
  const unquoted = firstLine.replace(/^["'](.*)["']$/, "$1").trim();
  if (unquoted.length === 0 || unquoted === placeholder.trim()) {
    return undefined;
  }
  return unquoted.length > TITLE_LIMIT
    ? unquoted.slice(0, TITLE_LIMIT).trim()
    : unquoted;
}
