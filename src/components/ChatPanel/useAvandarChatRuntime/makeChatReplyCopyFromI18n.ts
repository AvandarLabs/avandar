import { matchLiteral } from "@avandar/utils";
import { msg, plural } from "@lingui/core/macro";
import { match } from "ts-pattern";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";
import type { ChatReplyCopy } from "@/components/ChatPanel/useAvandarChatRuntime/chatRuntimeTurnHelpers";
import type { I18n, MessageDescriptor } from "@lingui/core";

/** The sentences of the reply copy whose names start with `Prefix`. */
type ReplyCopyWithPrefix<Prefix extends string> = Pick<
  ChatReplyCopy,
  Extract<keyof ChatReplyCopy, `${Prefix}${string}`>
>;

const MAP_ADDED = msg`Added the map to your dashboard (unsaved). Save the dashboard to keep it.`;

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
      return MAP_ADDED;
    })
    .exhaustive();
  return i18n._(descriptor);
}

/** What the assistant says about the SQL it applied, or did not apply. */
function _makeSqlReplyCopy(i18n: I18n): ReplyCopyWithPrefix<"sql"> {
  return {
    sqlApprovalRequired: i18n._(
      msg`SQL was not applied. Approve the assumed filter values to run this query.`,
    ),
    sqlSignInRequired: i18n._(
      msg`SQL was not applied. Sign in to approve filter values.`,
    ),
    sqlResultsReady: i18n._(msg`I ran the query. Your results are ready.`),
    sqlResultsEmpty: i18n._(msg`I ran the query, but no data matched it.`),
    sqlQueryFailed: i18n._(msg`I ran the query, but it failed.`),
    sqlQueryApplied: i18n._(msg`I applied the query in the Data Explorer.`),
  };
}

/** What the assistant says about adding a saved map to a dashboard. */
function _makeMapReplyCopy(i18n: I18n): ReplyCopyWithPrefix<"map"> {
  return {
    mapAdded: i18n._(MAP_ADDED),
    mapReadyToConfirm: i18n._(
      msg`Ready to add the map to your dashboard. Confirm the card below to save it.`,
    ),
    mapAccessUnverified: i18n._(
      msg`Could not verify access to this map right now. Check your connection and try again.`,
    ),
    mapNeedsDashboard: i18n._(
      msg`Open a dashboard or name which dashboard you want to add this map to.`,
    ),
    mapDashboardNotFound: i18n._(
      msg`Could not find an editable dashboard to add this map to. Open a dashboard or name one you can edit.`,
    ),
    mapsUnavailableOffline: i18n._(
      msg`Saved maps cannot be added while offline. Reconnect to discover or add saved maps.`,
    ),
    mapUnavailable: i18n._(
      msg`That map is no longer available in this workspace.`,
    ),
    mapNotAdded: i18n._(msg`I could not add a map to your dashboard.`),
  };
}

/**
 * Makes the assistant's fixed sentences in the language of the given i18n
 * instance. `useChatRuntimeCopy` calls it with the app's instance and
 * `loadConversationCopy` with the conversation's.
 */
export function makeChatReplyCopyFromI18n(i18n: I18n): ChatReplyCopy {
  return {
    ..._makeSqlReplyCopy(i18n),
    ..._makeMapReplyCopy(i18n),
    messageNotSent: i18n._(msg`(Message not sent.)`),
    offlineModelRequired: i18n._(
      msg`Offline mode needs the offline models. Download them from the Offline button under the message box, or turn offline mode off.`,
    ),
    dashboardOnlyBlock: i18n._(
      msg`I can only add that to a dashboard. Open a dashboard and ask me again there.`,
    ),
    formatDashboardBlockAdded: (block) => {
      return _buildDashboardBlockAddedMessage({ i18n, block });
    },
    noSql: i18n._(
      msg`I could not produce SQL offline. Try rephrasing or reconnect to use cloud chat.`,
    ),
    metadataQuery: i18n._(
      msg`Here is a query based on your workspace metadata.`,
    ),
    contextWindowExceeded: i18n._(
      msg`This question is too long for the offline models. Try a shorter question, or turn offline mode off to use online chat.`,
    ),
    agentAccessDenied: i18n._(
      msg`Answering data questions needs access to the Data Explorer in this workspace.`,
    ),
    agentUnavailable: i18n._(
      msg`The assistant could not answer that. Try again in a moment.`,
    ),
    chartNotBuilt: i18n._(
      msg`I couldn't build that chart. Its query kept failing.`,
    ),
    queryNotGenerated: i18n._(
      msg`I could not generate a query for that. Try rephrasing.`,
    ),
    caseTypesNotCreated: i18n._(
      msg`I could not create those case types. Try choosing again or describing what you want.`,
    ),
    formatCaseTypeDraftReady: (caseTypeName) => {
      return i18n._(
        msg`Here is a draft "${caseTypeName}" case type. Tweak anything below, then create it.`,
      );
    },
  };
}
