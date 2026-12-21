import { msg, plural } from "@lingui/core/macro";
import type { I18n } from "@lingui/core";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";

/** Formats a confirmation for a block queued by the chat runtime. */
export function dashboardBlockAddedMessage(
  i18n: I18n,
  block: ChatGeneratedDashboardBlock,
): string {
  switch (block.kind) {
    case "DataViz": {
      const { prompt } = block;
      switch (block.vizType) {
        case "bar": return i18n._(msg`Added "${prompt}" to your dashboard as a bar chart.`);
        case "line": return i18n._(msg`Added "${prompt}" to your dashboard as a line chart.`);
        case "area": return i18n._(msg`Added "${prompt}" to your dashboard as an area chart.`);
        case "scatter": return i18n._(msg`Added "${prompt}" to your dashboard as a scatter plot.`);
        case "pie": return i18n._(msg`Added "${prompt}" to your dashboard as a pie chart.`);
        case "table": return i18n._(msg`Added "${prompt}" to your dashboard as a table.`);
      }
      const exhaustive: never = block.vizType;
      return exhaustive;
    }
    case "HeadingBlock": return i18n._(msg`Added a heading: "${block.text}".`);
    case "ParagraphBlock": return i18n._(msg`Added a paragraph to your dashboard.`);
    case "QuoteBlock": return i18n._(msg`Added a quote to your dashboard.`);
    case "DividerBlock": return i18n._(msg`Added a divider to your dashboard.`);
    case "CalloutBlock": return i18n._(msg`Added a callout: "${block.title}".`);
    case "ListBlock": return i18n._(msg`${plural(block.items.length, { one: "Added a list with # item to your dashboard.", other: "Added a list with # items to your dashboard." })}`);
    case "CodeBlock": return i18n._(msg`Added a code block to your dashboard.`);
    case "TableBlock": return i18n._(msg`Added a table to your dashboard.`);
    case "Card": return i18n._(msg`Added a card: "${block.title}".`);
  }
}
