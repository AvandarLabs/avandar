import { matchLiteral } from "@avandar/utils";
import { msg, plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { match } from "ts-pattern";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";
import type { ChatRuntimeCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { I18n, MessageDescriptor } from "@lingui/core";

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

function _buildDataVizBlockDescriptor(
  block: Extract<ChatGeneratedDashboardBlock, { kind: "DataViz" }>,
): MessageDescriptor {
  const { prompt } = block;
  return matchLiteral(block.vizType, {
    bar: msg`Added "${prompt}" to your dashboard as a bar chart.`,
    line: msg`Added "${prompt}" to your dashboard as a line chart.`,
    area: msg`Added "${prompt}" to your dashboard as an area chart.`,
    scatter: msg`Added "${prompt}" to your dashboard as a scatter plot.`,
    pie: msg`Added "${prompt}" to your dashboard as a pie chart.`,
    table: msg`Added "${prompt}" to your dashboard as a table.`,
  });
}

/**
 * Formats the confirmation shown in the chat thread when a turn queues a
 * dashboard block and the model wrote no prose.
 */
function _buildDashboardBlockAddedMessage(
  options: Readonly<{
    i18n: I18n;
    block: ChatGeneratedDashboardBlock;
  }>,
): string {
  const { i18n, block } = options;
  const descriptor = match(block)
    .with({ kind: "DataViz" }, _buildDataVizBlockDescriptor)
    .with({ kind: "HeadingBlock" }, (headingBlock) => {
      return msg`Added a heading: "${headingBlock.text}".`;
    })
    .with({ kind: "ParagraphBlock" }, () => {
      return msg`Added a paragraph to your dashboard.`;
    })
    .with({ kind: "QuoteBlock" }, () => {
      return msg`Added a quote to your dashboard.`;
    })
    .with({ kind: "DividerBlock" }, () => {
      return msg`Added a divider to your dashboard.`;
    })
    .with({ kind: "CalloutBlock" }, (calloutBlock) => {
      return msg`Added a callout: "${calloutBlock.title}".`;
    })
    .with({ kind: "ListBlock" }, (listBlock) => {
      return msg`${plural(listBlock.items.length, {
        one: "Added a list with # item to your dashboard.",
        other: "Added a list with # items to your dashboard.",
      })}`;
    })
    .with({ kind: "CodeBlock" }, () => {
      return msg`Added a code block to your dashboard.`;
    })
    .with({ kind: "TableBlock" }, () => {
      return msg`Added a table to your dashboard.`;
    })
    .with({ kind: "Card" }, (cardBlock) => {
      return msg`Added a card: "${cardBlock.title}".`;
    })
    .with({ kind: "Map" }, () => {
      return msg`Added the map to your dashboard (unsaved). Save the dashboard to keep it.`;
    })
    .exhaustive();
  return i18n._(descriptor);
}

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
      return _buildDashboardBlockAddedMessage({ i18n, block });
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
