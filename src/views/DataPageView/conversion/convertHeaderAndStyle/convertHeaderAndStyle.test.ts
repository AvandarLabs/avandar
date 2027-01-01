/** Conversion of saved page headers and appearance. */
import { describe, expect, it } from "vitest";
import { ROOT } from "../__tests__/makeAvaPageConfigs";
import { convertHeaderAndStyle } from "./convertHeaderAndStyle";

describe("convertHeaderAndStyle", () => {
  it.each([
    { unit: "%", value: 100, width: "full", isReported: false },
    { unit: "%", value: 80, width: "full", isReported: true },
    { unit: "px", value: 680, width: "narrow", isReported: false },
    { unit: "px", value: 760, width: "narrow", isReported: true },
    { unit: "px", value: 780, width: "narrow", isReported: true },
    { unit: "px", value: 781, width: "standard", isReported: true },
    { unit: "px", value: 880, width: "standard", isReported: false },
    { unit: "px", value: 960, width: "standard", isReported: true },
    { unit: "px", value: 1100, width: "standard", isReported: true },
    { unit: "px", value: 1101, width: "full", isReported: true },
    { unit: "px", value: 1200, width: "full", isReported: true },
  ])(
    "converts $value $unit to $width",
    ({ unit, value, width, isReported }) => {
      const result = convertHeaderAndStyle({
        rootProps: { ...ROOT, containerMaxWidth: { unit, value } },
        name: "Page",
      });

      expect(result.style.width).toBe(width);
      const widthChange = result.changes.find(({ kind }) => {
        return kind === "width_changed";
      });
      if (isReported) {
        expect(widthChange?.detail).toEqual(
          expect.stringContaining(`${value}${unit}`),
        );
      } else {
        expect(widthChange).toBeUndefined();
      }
    },
  );

  it("omits a hidden subtitle and keeps the title hidden", () => {
    const result = convertHeaderAndStyle({
      rootProps: {
        ...ROOT,
        title: "Page title",
        subtitle: "Draft note",
        author: "",
        publishedAt: "",
        isSubtitleHidden: true,
        isTitleHidden: true,
      },
      name: "Page name",
    });

    expect(result.header).toEqual({ title: "Page title", hideTitle: true });
    expect(result.changes).toEqual([
      {
        kind: "header_text_hidden",
        detail: expect.stringContaining("subtitle"),
      },
    ]);
    expect(JSON.stringify(result)).not.toContain("Draft note");
  });

  it("leaves out hidden byline text and reports each populated field", () => {
    const result = convertHeaderAndStyle({
      rootProps: {
        ...ROOT,
        subtitle: "",
        isSubtitleHidden: true,
        isAuthorHidden: true,
        isPublishedAtHidden: true,
      },
      name: "Page name",
    });

    expect(result.header).toEqual({ title: ROOT.title });
    expect(result.changes).toEqual([
      { kind: "header_text_hidden", detail: expect.stringContaining("author") },
      { kind: "header_text_hidden", detail: expect.stringContaining("date") },
    ]);
  });

  it("falls back to the page name and keeps visible author and date text", () => {
    const result = convertHeaderAndStyle({
      rootProps: {
        ...ROOT,
        title: "  ",
        author: "  Public Health  ",
        publishedAt: "Spring, 2026",
      },
      name: "Page name",
    });

    expect(result.header).toEqual({
      title: "Page name",
      subtitle: ROOT.subtitle,
      author: "  Public Health  ",
      date: "Spring, 2026",
    });
    expect(result.changes).toEqual([]);
  });

  it("keeps known styles and reports nondefault page padding", () => {
    const result = convertHeaderAndStyle({
      rootProps: {
        ...ROOT,
        theme: "forest",
        typography: "mono",
        horizontalPadding: "sm",
        verticalPadding: "xl",
      },
      name: "Page",
    });

    expect(result.style).toEqual({
      width: "full",
      theme: "forest",
      typography: "mono",
    });
    expect(result.changes).toEqual([
      { kind: "spacing_changed", detail: expect.stringMatching(/sm.*xl/) },
    ]);
  });

  it("uses the old reader's defaults for missing padding and unknown style choices", () => {
    const result = convertHeaderAndStyle({
      rootProps: {
        theme: "sepia",
        typography: "print",
        containerMaxWidth: { unit: "invalid", value: 400 },
      },
      name: "Page",
    });

    expect(result).toEqual({
      header: { title: "Page" },
      style: { width: "full", theme: "default", typography: "system" },
      changes: [],
    });
  });
});
