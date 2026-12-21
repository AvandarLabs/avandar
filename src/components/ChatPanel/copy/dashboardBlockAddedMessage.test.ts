import { setupI18n } from "@lingui/core";
import { describe, expect, it } from "vitest";
import { messages as traditionalChineseMessages } from "@/i18n/locales/zh-Hant/messages";
import { messages as englishMessages } from "@/i18n/locales/en/messages";
import { messages as arabicMessages } from "@/i18n/locales/ar/messages";
import { messages as frenchMessages } from "@/i18n/locales/fr/messages";
import { messages as portugueseMessages } from "@/i18n/locales/pt/messages";
import { messages as swahiliMessages } from "@/i18n/locales/sw/messages";
import { messages as simplifiedChineseMessages } from "@/i18n/locales/zh-Hans/messages";
import { messages as spanishMessages } from "@/i18n/locales/es/messages";
import { dashboardBlockAddedMessage } from "./dashboardBlockAddedMessage";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";

const i18n = setupI18n({ locale: "en", messages: { en: englishMessages } });

describe("dashboardBlockAddedMessage", () => {
  it.each([
    ["ar", arabicMessages], ["es", spanishMessages], ["fr", frenchMessages],
    ["pt", portugueseMessages], ["sw", swahiliMessages],
    ["zh-Hans", simplifiedChineseMessages], ["zh-Hant", traditionalChineseMessages],
  ])("renders translated copy with its value in %s", (locale, messages) => {
    const localized = setupI18n({ locale, messages: { [locale]: messages } });
    const result = dashboardBlockAddedMessage(localized, {
      kind: "CalloutBlock", title: "Example", body: "Body",
    });
    expect(result).toContain("Example");
    expect(result).not.toContain("Added a callout");
    expect(result).not.toContain("{0}");
  });
  it("renders a callout in Traditional Chinese", () => {
    const chinese = setupI18n({
      locale: "zh-Hant", messages: { "zh-Hant": traditionalChineseMessages },
    });
    expect(dashboardBlockAddedMessage(chinese, {
      kind: "CalloutBlock", title: "Test", body: "Body",
    })).toBe("已新增標註框：「Test」。");
  });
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
