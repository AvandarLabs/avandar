import { describe, expect, it } from "vitest";
import { assembleQuantities } from "./assembleQuantities";
import type { TextItem } from "../pdfSniff.types";

function item({
  text,
  x,
  y,
  width,
}: {
  text: string;
  x: number;
  y: number;
  width?: number;
}): TextItem {
  return {
    text,
    x,
    y,
    width: width ?? text.length * 5,
    height: 8,
    fontName: "f1",
    unmappedCharRatio: 0,
  };
}

/** The OCHA funding bar, as pdf.js actually delivers it. */
function fundingBar(): readonly TextItem[] {
  return [
    item({ text: "WASH", x: 334.34, y: 426.04, width: 16.44 }),
    item({ text: "3", x: 513.06, y: 425.9, width: 3.63 }),
    item({ text: "M", x: 516.7, y: 425.9, width: 5.42 }),
    item({ text: " ", x: 522.11, y: 425.9, width: 0.23 }),
    item({ text: "(15%)", x: 523.77, y: 425.9, width: 15.78 }),
  ];
}

describe("assembleQuantities", () => {
  it("reads a number, its magnitude suffix and its share as one quantity", () => {
    const { quantities } = assembleQuantities(fundingBar());

    expect(quantities).toHaveLength(1);
    expect(quantities[0]!.text).toBe("3 M (15%)");
    expect(quantities[0]!.value).toBe("3000000");
  });

  it("keeps the magnitude suffix out of the labels", () => {
    // The defect this exists to fix: "M (15%)" assembled into a label of its
    // own, sitting 13 points from the figure while the pillar name it belongs
    // to was 172 points away, so every bar paired with its own unit.
    const { labelItems } = assembleQuantities(fundingBar());

    expect(
      labelItems.map((textItem) => {
        return textItem.text;
      }),
    ).toEqual(["WASH"]);
  });

  it("anchors the quantity on the numeral, not on the whole run", () => {
    // The figure is printed where the numeral is. A trailing suffix or share
    // extends the run to the right without moving the figure, and pairing on
    // the run's centre pushes each bar's amount towards the next row's label.
    const { quantities } = assembleQuantities(fundingBar());

    expect(quantities[0]!.item.x).toBe(513.06);
    expect(quantities[0]!.item.width).toBe(3.63);
    // Provenance still covers everything that was read.
    expect(quantities[0]!.bbox[0]).toBe(513.06);
    expect(quantities[0]!.bbox[1]).toBe(425.9);
    expect(quantities[0]!.bbox[2]).toBeCloseTo(539.55, 5);
    expect(quantities[0]!.bbox[3]).toBeCloseTo(433.9, 5);
  });

  it("scales a spelled-out magnitude word", () => {
    const { quantities } = assembleQuantities([
      item({ text: "1.2", x: 100, y: 300, width: 12 }),
      item({ text: "million", x: 113, y: 300, width: 30 }),
    ]);

    expect(quantities[0]!.value).toBe("1200000");
    expect(quantities[0]!.unit).toBe("n");
  });

  it("scales a thousands suffix", () => {
    const { quantities } = assembleQuantities([
      item({ text: "450", x: 100, y: 300, width: 12 }),
      item({ text: "K", x: 113, y: 300, width: 6 }),
    ]);

    expect(quantities[0]!.value).toBe("450000");
  });

  it("leaves a distant token alone", () => {
    // 20 points of white space is a neighbouring column, not a suffix. This
    // is `assembleLabels`' own gap test, which is the point of sharing it.
    const { quantities, labelItems } = assembleQuantities([
      item({ text: "3", x: 100, y: 300, width: 4 }),
      item({ text: "M", x: 124, y: 300, width: 5 }),
    ]);

    expect(quantities[0]!.value).toBe("3");
    expect(
      labelItems.map((textItem) => {
        return textItem.text;
      }),
    ).toEqual(["M"]);
  });

  it("leaves a token on another line alone", () => {
    const { quantities, labelItems } = assembleQuantities([
      item({ text: "3", x: 100, y: 300, width: 4 }),
      item({ text: "M", x: 104, y: 288, width: 5 }),
    ]);

    expect(quantities[0]!.value).toBe("3");
    expect(labelItems).toHaveLength(1);
  });

  it("reads a percent sign that arrived as its own item", () => {
    const { quantities, labelItems } = assembleQuantities([
      item({ text: "2.6", x: 100, y: 300, width: 12 }),
      item({ text: "%", x: 113, y: 300, width: 5 }),
    ]);

    expect(quantities[0]!.value).toBe("2.6");
    expect(quantities[0]!.unit).toBe("percent");
    expect(labelItems).toHaveLength(0);
  });

  it("reads a percent that pdf.js delivered whole", () => {
    const { quantities } = assembleQuantities([
      item({ text: "2.6%", x: 100, y: 300, width: 20 }),
    ]);

    expect(quantities[0]!.value).toBe("2.6");
    expect(quantities[0]!.unit).toBe("percent");
  });

  it("reads a currency symbol as the unit, leading or trailing", () => {
    const leading = assembleQuantities([
      item({ text: "$3,000", x: 100, y: 300, width: 25 }),
    ]);
    const trailing = assembleQuantities([
      item({ text: "3,000", x: 100, y: 300, width: 20 }),
      item({ text: "US$", x: 121, y: 300, width: 12 }),
    ]);

    expect(leading.quantities[0]!.value).toBe("3000");
    expect(leading.quantities[0]!.unit).toBe("usd");
    expect(trailing.quantities[0]!.value).toBe("3000");
    expect(trailing.quantities[0]!.unit).toBe("usd");
  });

  it("treats a parenthesised share as an annotation, not as the unit", () => {
    // "3 M (15%)" is three million, of which 15% is a second figure about the
    // same bar. Reading the share as the unit would say the bar IS 3%.
    const { quantities } = assembleQuantities(fundingBar());

    expect(quantities[0]!.unit).toBe("n");
  });

  it("does not merge two numbers", () => {
    // A choropleth legend's bin boundaries sit side by side. Neither is the
    // other's magnitude.
    const { quantities } = assembleQuantities([
      item({ text: "10", x: 100, y: 50, width: 10 }),
      item({ text: "500", x: 111, y: 50, width: 15 }),
    ]);

    expect(
      quantities.map((quantity) => {
        return quantity.value;
      }),
    ).toEqual(["10", "500"]);
  });

  it("returns quantities and labels in the region's own order", () => {
    // Label order decides how `assembleLabels` agglomerates and how ties
    // break during pairing, so scanning left to right must not reorder what
    // comes out.
    const { quantities, labelItems } = assembleQuantities([
      item({ text: "KHARTOUM", x: 480, y: 302, width: 45 }),
      item({ text: "408", x: 490, y: 292, width: 15 }),
      item({ text: "KASSALA", x: 560, y: 402, width: 40 }),
      item({ text: "200", x: 566, y: 392, width: 15 }),
    ]);

    expect(
      quantities.map((quantity) => {
        return quantity.value;
      }),
    ).toEqual(["408", "200"]);
    expect(
      labelItems.map((textItem) => {
        return textItem.text;
      }),
    ).toEqual(["KHARTOUM", "KASSALA"]);
  });

  it("leaves a plain figure exactly as normalizeCellValue leaves it", () => {
    const { quantities } = assembleQuantities([
      item({ text: "1,234", x: 100, y: 300, width: 20 }),
    ]);

    expect(quantities[0]!.value).toBe("1234");
    expect(quantities[0]!.unit).toBe("n");
    expect(quantities[0]!.item.text).toBe("1,234");
  });

  it("drops whitespace-only items from both halves", () => {
    const { quantities, labelItems } = assembleQuantities([
      item({ text: "408", x: 100, y: 300, width: 12 }),
      item({ text: " ", x: 112, y: 300, width: 8 }),
    ]);

    expect(quantities).toHaveLength(1);
    expect(labelItems).toHaveLength(0);
  });
});
