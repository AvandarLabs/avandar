import { setupI18n } from "@lingui/core";
import { describe, expect, it } from "vitest";
import { messages as spanishMessages } from "@/i18n/locales/es/messages";
import { dashboardBlockAddedMessage } from "./dashboardBlockAddedMessage";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";

const i18n = setupI18n({ locale: "en" });

describe("dashboardBlockAddedMessage", () => {
  it("renders a confirmation in Spanish", () => {
    const spanish = setupI18n({ locale: "es", messages: { es: spanishMessages } });
    expect(dashboardBlockAddedMessage(spanish, {
      kind: "DataViz", prompt: "Ventas", sql: "select 1", vizType: "bar",
    })).toContain("gráfico de barras");
  });
  it.each([
    ["bar", "a bar chart"], ["line", "a line chart"], ["area", "an area chart"],
    ["scatter", "a scatter plot"], ["pie", "a pie chart"], ["table", "a table"],
  ] as const)("formats %s", (vizType, label) => {
    expect(dashboardBlockAddedMessage(i18n, { kind: "DataViz", prompt: "Sales", sql: "select 1", vizType })).toBe(`Added "Sales" to your dashboard as ${label}.`);
  });
  it.each([
    [{ kind: "HeadingBlock", text: "Title" }, 'Added a heading: "Title".'],
    [{ kind: "ParagraphBlock", text: "Text" }, "Added a paragraph to your dashboard."],
    [{ kind: "QuoteBlock", quote: "Quote" }, "Added a quote to your dashboard."],
    [{ kind: "DividerBlock" }, "Added a divider to your dashboard."],
    [{ kind: "CalloutBlock", title: "Note", body: "Body" }, 'Added a callout: "Note".'],
    [{ kind: "ListBlock", items: ["a"] }, "Added a list with 1 item to your dashboard."],
    [{ kind: "ListBlock", items: ["a", "b"] }, "Added a list with 2 items to your dashboard."],
    [{ kind: "CodeBlock", code: "x" }, "Added a code block to your dashboard."],
    [{ kind: "TableBlock", data: "x" }, "Added a table to your dashboard."],
    [{ kind: "Card", title: "Card" }, 'Added a card: "Card".'],
  ] satisfies Array<[ChatGeneratedDashboardBlock, string]>)("formats $kind", (block, expected) => {
    expect(dashboardBlockAddedMessage(i18n, block)).toBe(expected);
  });
});
