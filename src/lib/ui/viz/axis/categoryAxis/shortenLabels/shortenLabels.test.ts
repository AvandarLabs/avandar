import { describe, expect, it } from "vitest";
import { shortenLabels } from "@/lib/ui/viz/axis/categoryAxis/shortenLabels/shortenLabels";

/** Makes every character 1px wide, so widths equal text lengths. */
function _measureText(text: string): number {
  return text.length;
}

function _shortenTexts({
  labels,
  maxWidths,
}: Readonly<{
  labels: readonly string[];
  maxWidths: readonly number[];
}>): string[] {
  return shortenLabels({ labels, maxWidths, measureText: _measureText }).map(
    ({ text }) => {
      return text;
    },
  );
}

describe("shortenLabels", () => {
  it("leaves a label that fits as it is", () => {
    expect(
      shortenLabels({
        labels: ["Solicitar"],
        maxWidths: [9],
        measureText: _measureText,
      }),
    ).toEqual([{ text: "Solicitar", isShortened: false }]);
  });

  it("drops the end of a label that is too wide", () => {
    expect(
      shortenLabels({
        labels: ["Solicitar ayuda"],
        maxWidths: [12],
        measureText: _measureText,
      }),
    ).toEqual([{ text: "Solicitar a…", isShortened: true }]);
  });

  it("drops the space before the ellipsis", () => {
    expect(
      _shortenTexts({ labels: ["Solicitar ayuda"], maxWidths: [11] }),
    ).toEqual(["Solicitar…"]);
  });

  it("drops the middle of every shortened label when ends would match", () => {
    expect(
      _shortenTexts({
        labels: [
          "Sumarse - Recibida",
          "Sumarse - Aprobada",
          "Otro",
          "Un nombre largo",
        ],
        maxWidths: [11, 11, 11, 11],
      }),
    ).toEqual(["Sumar…ibida", "Sumar…obada", "Otro", "Un no…largo"]);
  });

  it("keeps cutting ends when only repeated names match", () => {
    expect(
      _shortenTexts({
        labels: ["Solicitar ayuda", "Solicitar ayuda"],
        maxWidths: [6, 6],
      }),
    ).toEqual(["Solic…", "Solic…"]);
  });

  it("uses each label's own room", () => {
    expect(
      _shortenTexts({ labels: ["abcdefgh", "ijklmnop"], maxWidths: [4, 6] }),
    ).toEqual(["abc…", "ijklm…"]);
  });

  it("never splits an emoji", () => {
    expect(
      shortenLabels({
        labels: ["😀😀😀😀"],
        maxWidths: [3],
        measureText: (text) => {
          return [...text].length;
        },
      })[0]?.text,
    ).toBe("😀😀…");
  });

  it("falls back to an ellipsis when nothing fits", () => {
    expect(_shortenTexts({ labels: ["abc"], maxWidths: [0] })).toEqual(["…"]);
  });
});
