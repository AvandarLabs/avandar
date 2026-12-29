import { describe, expect, it } from "vitest";
import { wrapLabel } from "@/lib/ui/viz/axis/categoryAxis/wrapLabel/wrapLabel";

/** Makes every character 1px wide, so widths equal text lengths. */
function _measureText(text: string): number {
  return text.length;
}

function _wrap(options: {
  text: string;
  maxWidth: number;
  maxLines?: number;
}): string[] | undefined {
  return wrapLabel({ maxLines: 3, measureText: _measureText, ...options });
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
});
