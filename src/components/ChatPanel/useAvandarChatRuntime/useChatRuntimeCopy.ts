import { useLingui } from "@lingui/react/macro";
import { dashboardBlockAddedMessage } from "@/components/ChatPanel/copy/dashboardBlockAddedMessage/dashboardBlockAddedMessage";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";

/**
 * Locale and translated placeholder titles passed from `useAvandarChatRuntime`
 * when requesting generated chat session titles.
 */
export type TitleRequestCopy = {
  locale: string;
  placeholders: {
    data: string;
    "case-design": string;
  };
};

/** Builds localized runtime and session-title copy for the chat runtime. */
export function useChatRuntimeCopy(): {
  copy: ChatRuntimeCopy;
  titleRequestCopy: TitleRequestCopy;
} {
  const { i18n, t } = useLingui();
  const titleRequestCopy: TitleRequestCopy = {
    locale: i18n.locale,
    placeholders: {
      data: t`New chat`,
      "case-design": t`New case type`,
    },
  };
  const copy: ChatRuntimeCopy = {
    messageNotSent: t`(Message not sent.)`,
    offlineModelRequired: t`Offline mode needs the offline models. Download them from the Offline button under the message box, or turn offline mode off.`,
    sqlApprovalRequired: t`SQL was not applied. Approve the assumed filter values to run this query.`,
    sqlSignInRequired: t`SQL was not applied. Sign in to approve filter values.`,
    sqlResultsReady: t`I ran the query. Your results are ready.`,
    sqlResultsEmpty: t`I ran the query, but no data matched it.`,
    sqlQueryFailed: t`I ran the query, but it failed.`,
    sqlQueryApplied: t`I applied the query in the Data Explorer.`,
    formatDashboardBlockAdded: (block) => {
      return dashboardBlockAddedMessage({ i18n, block });
    },
    dashboardOnlyBlock: t`I can only add that to a dashboard. Open a dashboard and ask me again there.`,
    fallbackTitle: t`Chat request failed`,
    fallbackMessage: t`The online assistant is unreachable. Answer this message with the offline models on this computer instead?`,
    fallbackAction: t`Answer offline`,
    replying: t`Replying…`,
    understandingQuestion: t`Understanding your question…`,
    writingQuery: t`Writing query…`,
    generatingSql: t`Generating SQL…`,
    repairingQuery: t`Repairing query…`,
    fixingQuery: t`Fixing query…`,
    noSql: t`I could not produce SQL offline. Try rephrasing or reconnect to use cloud chat.`,
    metadataQuery: t`Here is a query based on your workspace metadata.`,
    contextWindowExceeded: t`This question is too long for the offline models. Try a shorter question, or turn offline mode off to use online chat.`,
    agentAccessDenied: t`Answering data questions needs access to the Data Explorer in this workspace.`,
    agentUnavailable: t`The assistant could not answer that. Try again in a moment.`,
    chartNotBuilt: t`I couldn't build that chart. Its query kept failing.`,
  };
  return { copy, titleRequestCopy };
}
