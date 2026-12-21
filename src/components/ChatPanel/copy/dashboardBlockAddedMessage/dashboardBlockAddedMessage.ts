import { matchLiteral } from "@avandar/utils";
import { msg, plural } from "@lingui/core/macro";
import { match } from "ts-pattern";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";
import type { I18n, MessageDescriptor } from "@lingui/core";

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
 * Formats the localized confirmation shown in the chat thread when a turn
 * queues a dashboard block without model prose. Used by `useChatRuntimeCopy`
 * to build the chat runtime's dashboard-block fallback callback.
 */
export function dashboardBlockAddedMessage(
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
    .exhaustive();
  return i18n._(descriptor);
}
