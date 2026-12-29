import { describe, expect, it } from "vitest";
import { assembleWords } from "./assembleWords";
import type { TextItem } from "../pdfSniff.types";
import { prop } from "@avandar/utils";

function glyph({
  text,
  x,
  y = 100,
  width = 6,
}: {
  text: string;
  x: number;
  y?: number;
  width?: number;
}): TextItem {
  return {
    text,
    x,
    y,
    width,
    height: 10,
    fontName: "f1",
    unmappedCharRatio: 0,
  };
}

describe("assembleWords", () => {
  it("leaves items that already contain spaces alone", () => {
    // The common case. Most generators emit whole words or whole lines, and
    // re-splitting them would be a regression.
    const items = [
      glyph({ text: "Deaths by state", x: 100, y: 100, width: 60 }),
    ];
    expect(assembleWords(items)).toEqual(items);
  });

  it("joins adjacent glyphs into one word", () => {
    const items = [
      glyph({ text: "K", x: 100 }),
      glyph({ text: "h", x: 106 }),
      glyph({ text: "a", x: 112 }),
      glyph({ text: "r", x: 118 }),
    ];

    const words = assembleWords(items);

    expect(words).toHaveLength(1);
    expect(words[0]!.text).toBe("Khar");
    expect(words[0]!.x).toBe(100);
  });

  it("splits on a gap wide enough to be a space", () => {
    // 6pt glyphs on a 10pt font: a 5pt gap is a space, a 0pt gap is not.
    const items = [
      glyph({ text: "R", x: 100 }),
      glyph({ text: "e", x: 106 }),
      glyph({ text: "d", x: 112 }),
      glyph({ text: "S", x: 123 }),
      glyph({ text: "e", x: 129 }),
      glyph({ text: "a", x: 135 }),
    ];

    const words = assembleWords(items);

    expect(
      words.map(prop("text")),
    ).toEqual(["Red", "Sea"]);
  });

  it("spans the full width of the assembled word", () => {
    const items = [
      glyph({ text: "a", x: 100 }),
      glyph({ text: "b", x: 106 }),
      glyph({ text: "c", x: 112 }),
    ];

    const [word] = assembleWords(items);

    // Left edge of the first glyph to right edge of the last.
    expect(word!.x).toBe(100);
    expect(word!.width).toBeCloseTo(18, 5);
  });

  it("does not join glyphs on different lines", () => {
    const items = [
      glyph({ text: "a", x: 100, y: 200 }),
      glyph({ text: "b", x: 106, y: 100 }),
    ];

    const words = assembleWords(items);

    expect(words).toHaveLength(2);
  });

  it("does not join glyphs in different fonts", () => {
    // A bold run-in label followed by body text is two words even with no
    // gap, and the repeating-block parser depends on that boundary surviving.
    const items = [
      { ...glyph({ text: "a", x: 100 }), fontName: "bold" },
      { ...glyph({ text: "b", x: 106 }), fontName: "body" },
    ];

    const words = assembleWords(items);

    expect(words).toHaveLength(2);
  });

  it("preserves the worst unmapped-character ratio in the run", () => {
    const items = [
      { ...glyph({ text: "8", x: 100 }), unmappedCharRatio: 0 },
      { ...glyph({ text: "", x: 106 }), unmappedCharRatio: 1 },
      { ...glyph({ text: "7", x: 112 }), unmappedCharRatio: 0 },
    ];

    const [word] = assembleWords(items);

    // Losing this would let a broken ToUnicode map through the guard.
    expect(word!.unmappedCharRatio).toBe(1);
  });
});
