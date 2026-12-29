import { describe, expect, it, vi } from "vitest";
import { wrapLabel } from "@/lib/ui/viz/axis/categoryAxis/wrapLabel/wrapLabel";

function _wrap(options: {
  text: string;
  maxWidth: number;
  maxLines?: number;
}): string[] | undefined {
  return wrapLabel({
    maxLines: 3,
    // Makes every character 1px wide, so widths equal text lengths.
    measureText: (text) => {
      return text.length;
    },
    ...options,
  });
}

describe("wrapLabel", () => {
  it("keeps a label that fits on one line", () => {
    expect(_wrap({ text: "Solicitar ayuda", maxWidth: 15 })).toEqual([
      "Solicitar ayuda",
    ]);
  });

  it("fills each line with as many words as fit", () => {
    expect(_wrap({ text: "Sumarse como aliado", maxWidth: 12 })).toEqual([
      "Sumarse como",
      "aliado",
    ]);
  });

  it("is undefined when a word is wider than a line", () => {
    expect(_wrap({ text: "Inscribirse ya", maxWidth: 10 })).toBeUndefined();
  });

  it("is undefined when the label needs too many lines", () => {
    expect(
      _wrap({ text: "uno dos tres", maxWidth: 4, maxLines: 2 }),
    ).toBeUndefined();
  });

  it("keeps a blank label as one blank line", () => {
    expect(_wrap({ text: "", maxWidth: 10 })).toEqual([""]);
  });

  it("returns undefined immediately without measuring when maxWidth is nonpositive", () => {
    const measureText = vi.fn((text: string) => {
      return text.length;
    });
    expect(
      wrapLabel({ text: "hello world", maxWidth: 0, maxLines: 3, measureText }),
    ).toBeUndefined();
    expect(
      wrapLabel({
        text: "hello world",
        maxWidth: -10,
        maxLines: 3,
        measureText,
      }),
    ).toBeUndefined();
    expect(measureText).not.toHaveBeenCalled();
  });

  it("stops measuring after exceeding maxLines on a 10,000-word label", () => {
    const longLabel = Array.from({ length: 10_000 }, () => {
      return "abcdefghij";
    }).join(" ");
    const measureText = vi.fn((text: string) => {
      return text.length;
    });
    expect(
      wrapLabel({
        text: longLabel,
        maxWidth: 10,
        maxLines: 3,
        measureText,
      }),
    ).toBeUndefined();
    expect(measureText.mock.calls.length).toBeLessThanOrEqual(6);
  });

  it("stops at the first oversize word without measuring remaining words", () => {
    const longLabel = `oversizeword ${Array.from({ length: 1000 }, () => {
      return "a";
    }).join(" ")}`;
    const measureText = vi.fn((text: string) => {
      return text.length;
    });
    expect(
      wrapLabel({
        text: longLabel,
        maxWidth: 5,
        maxLines: 3,
        measureText,
      }),
    ).toBeUndefined();
    expect(measureText).toHaveBeenCalledTimes(1);
  });
});
