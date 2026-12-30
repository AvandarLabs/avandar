import { constant } from "@avandar/utils";
import { setupI18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { renderHook } from "@testing-library/react";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { messages as arabicMessages } from "@/i18n/locales/ar/messages";
import { messages as englishMessages } from "@/i18n/locales/en/messages";
import { messages as spanishMessages } from "@/i18n/locales/es/messages";
import { messages as frenchMessages } from "@/i18n/locales/fr/messages";
import { messages as portugueseMessages } from "@/i18n/locales/pt/messages";
import { messages as swahiliMessages } from "@/i18n/locales/sw/messages";
import { messages as simplifiedChineseMessages } from "@/i18n/locales/zh-Hans/messages";
import { messages as traditionalChineseMessages } from "@/i18n/locales/zh-Hant/messages";
import { useChatRuntimeCopy } from "./useChatRuntimeCopy";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";
import type { I18n } from "@lingui/core";
import type { ReactNode } from "react";

const i18n = setupI18n({ locale: "en", messages: { en: englishMessages } });

/** Formats a confirmation through the hook, as the chat runtime does. */
function _formatWithHook(
  options: Readonly<{ i18n: I18n; block: ChatGeneratedDashboardBlock }>,
): string {
  const { result } = renderHook(useChatRuntimeCopy, {
    wrapper: ({ children }: { children: ReactNode }) => {
      return createElement(I18nProvider, { i18n: options.i18n }, children);
    },
  });
  return result.current.copy.formatDashboardBlockAdded(options.block);
}

describe("useChatRuntimeCopy formatDashboardBlockAdded", () => {
  it.each([
    ["ar", arabicMessages],
    ["es", spanishMessages],
    ["fr", frenchMessages],
    ["pt", portugueseMessages],
    ["sw", swahiliMessages],
    ["zh-Hans", simplifiedChineseMessages],
    ["zh-Hant", traditionalChineseMessages],
  ])(
    "interpolates the callout title into translated %s copy without raw placeholders",
    (locale, messages) => {
      const localized = setupI18n({
        locale,
        messages: { [locale]: messages },
      });
      const result = _formatWithHook({
        i18n: localized,
        block: { kind: "CalloutBlock", title: "Example", body: "Body" },
      });
      expect(result).toContain("Example");
      expect(result).not.toContain("Added a callout");
      expect(result).not.toContain("{0}");
    },
  );

  it("wraps the callout title in Traditional Chinese quotation marks", () => {
    const chinese = setupI18n({
      locale: "zh-Hant",
      messages: { "zh-Hant": traditionalChineseMessages },
    });
    expect(
      _formatWithHook({
        i18n: chinese,
        block: { kind: "CalloutBlock", title: "Test", body: "Body" },
      }),
    ).toBe("已新增標註框：「Test」。");
  });

  it.each([
    {
      count: 0,
      expected: "تمت إضافة قائمة بلا عناصر إلى لوحة المعلومات.",
    },
    {
      count: 1,
      expected: "تمت إضافة قائمة تحتوي على عنصر واحد إلى لوحة المعلومات.",
    },
    {
      count: 2,
      expected: "تمت إضافة قائمة تحتوي على عنصرين إلى لوحة المعلومات.",
    },
    {
      count: 3,
      expected: "تمت إضافة قائمة تحتوي على 3 عناصر إلى لوحة المعلومات.",
    },
    {
      count: 11,
      expected: "تمت إضافة قائمة تحتوي على 11 عنصرًا إلى لوحة المعلومات.",
    },
    {
      count: 100,
      expected: "تمت إضافة قائمة تحتوي على 100 عنصر إلى لوحة المعلومات.",
    },
  ])(
    "uses the Arabic plural form for a list of $count items",
    ({ count, expected }) => {
      const arabic = setupI18n({
        locale: "ar",
        messages: { ar: arabicMessages },
      });
      expect(
        _formatWithHook({
          i18n: arabic,
          block: {
            kind: "ListBlock",
            items: Array.from({ length: count }, constant("a")),
          },
        }),
      ).toBe(expected);
    },
  );

  it("names a bar chart as gráfico de barras in Spanish", () => {
    const spanish = setupI18n({
      locale: "es",
      messages: { es: spanishMessages },
    });
    expect(
      _formatWithHook({
        i18n: spanish,
        block: {
          kind: "DataViz",
          prompt: "Ventas",
          sql: "select 1",
          vizType: "bar",
        },
      }),
    ).toContain("gráfico de barras");
  });

  it.each([
    ["bar", "a bar chart"],
    ["line", "a line chart"],
    ["area", "an area chart"],
    ["scatter", "a scatter plot"],
    ["pie", "a pie chart"],
    ["table", "a table"],
  ] as const)(
    "names %s as %s in the English DataViz confirmation",
    (vizType, label) => {
      expect(
        _formatWithHook({
          i18n,
          block: {
            kind: "DataViz",
            prompt: "Sales",
            sql: "select 1",
            vizType,
          },
        }),
      ).toBe(`Added "Sales" to your dashboard as ${label}.`);
    },
  );

  it.each([
    {
      caseName: "HeadingBlock",
      block: { kind: "HeadingBlock", text: "Title" },
      expected: 'Added a heading: "Title".',
    },
    {
      caseName: "ParagraphBlock",
      block: { kind: "ParagraphBlock", text: "Text" },
      expected: "Added a paragraph to your dashboard.",
    },
    {
      caseName: "QuoteBlock",
      block: { kind: "QuoteBlock", quote: "Quote" },
      expected: "Added a quote to your dashboard.",
    },
    {
      caseName: "DividerBlock",
      block: { kind: "DividerBlock" },
      expected: "Added a divider to your dashboard.",
    },
    {
      caseName: "CalloutBlock",
      block: { kind: "CalloutBlock", title: "Note", body: "Body" },
      expected: 'Added a callout: "Note".',
    },
    {
      caseName: "singular ListBlock",
      block: { kind: "ListBlock", items: ["a"] },
      expected: "Added a list with 1 item to your dashboard.",
    },
    {
      caseName: "plural ListBlock",
      block: { kind: "ListBlock", items: ["a", "b"] },
      expected: "Added a list with 2 items to your dashboard.",
    },
    {
      caseName: "CodeBlock",
      block: { kind: "CodeBlock", code: "x" },
      expected: "Added a code block to your dashboard.",
    },
    {
      caseName: "TableBlock",
      block: { kind: "TableBlock", data: "x" },
      expected: "Added a table to your dashboard.",
    },
    {
      caseName: "Card",
      block: { kind: "Card", title: "Card" },
      expected: 'Added a card: "Card".',
    },
    {
      caseName: "Map",
      block: { kind: "Map", mapId: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa" },
      expected:
        "Added the map to your dashboard (unsaved). Save the dashboard to keep it.",
    },
  ] satisfies Array<{
    caseName: string;
    block: ChatGeneratedDashboardBlock;
    expected: string;
  }>)(
    "returns the expected English confirmation for $caseName",
    ({ block, expected }) => {
      expect(_formatWithHook({ i18n, block })).toBe(expected);
    },
  );
});
