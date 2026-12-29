import { describe, expect, it } from "vitest";
import { parseRunInLabels } from "./parseRunInLabels";
import type { TextLine } from "../pdfSniff.types";
import { prop } from "@avandar/utils";

function line({
  text,
  y,
  fontName = "body",
}: {
  text: string;
  y: number;
  fontName?: string;
}): TextLine {
  return {
    y,
    text,
    items: [
      {
        text,
        x: 100,
        y,
        width: text.length * 4,
        height: 9,
        fontName,
        unmappedCharRatio: 0,
      },
    ],
  };
}

describe("parseRunInLabels", () => {
  it("splits a numbered heading from its labelled paragraphs", () => {
    const blocks = parseRunInLabels([
      line({
        text: "1. Surveillance, early detection and case management",
        y: 500,
        fontName: "bold",
      }),
      line({ text: "Responses: To strengthen outbreak surveillance", y: 480 }),
      line({
        text: "Challenges: Reporting delays hinder confirmation",
        y: 460,
      }),
      line({ text: "Priorities: Maintaining and expanding CTCs", y: 440 }),
    ]);

    expect(blocks).toHaveLength(1);
    expect(blocks[0]!.heading).toBe(
      "Surveillance, early detection and case management",
    );
    expect(blocks[0]!.number).toBe(1);
    expect(blocks[0]!.fields).toEqual({
      Responses: "To strengthen outbreak surveillance",
      Challenges: "Reporting delays hinder confirmation",
      Priorities: "Maintaining and expanding CTCs",
    });
  });

  it("joins a field that wraps onto following lines", () => {
    const blocks = parseRunInLabels([
      line({ text: "2. Water quality", y: 500, fontName: "bold" }),
      line({ text: "Responses: Providing safe water and proper", y: 480 }),
      line({ text: "sanitation is central to stopping cholera.", y: 460 }),
      line({ text: "Challenges: One in four water sources is unsafe", y: 440 }),
    ]);

    expect(blocks[0]!.fields.Responses).toBe(
      "Providing safe water and proper sanitation is central to stopping cholera.",
    );
  });

  it("returns several blocks from one region", () => {
    const blocks = parseRunInLabels([
      line({ text: "1. Surveillance", y: 500, fontName: "bold" }),
      line({ text: "Responses: A", y: 480 }),
      line({ text: "2. Water quality", y: 440, fontName: "bold" }),
      line({ text: "Responses: B", y: 420 }),
    ]);

    expect(
      blocks.map(prop("number")),
    ).toEqual([1, 2]);
  });

  it("ignores a colon in the middle of a sentence", () => {
    // "at 09:00" and "the following: a, b" must not become field labels.
    const blocks = parseRunInLabels([
      line({ text: "1. Logistics", y: 500, fontName: "bold" }),
      line({ text: "Responses: Deliveries arrive at 09:00 daily", y: 480 }),
    ]);

    expect(Object.keys(blocks[0]!.fields)).toEqual(["Responses"]);
    expect(blocks[0]!.fields.Responses).toBe(
      "Deliveries arrive at 09:00 daily",
    );
  });

  it("returns nothing when there is no numbered heading", () => {
    const blocks = parseRunInLabels([
      line({
        text: "Just a paragraph of prose with no structure at all.",
        y: 500,
      }),
    ]);

    expect(blocks).toEqual([]);
  });

  it("handles a heading with no number", () => {
    // FUNDING and HIGHLIGHTS are section headings in the same documents.
    const blocks = parseRunInLabels([
      line({ text: "FUNDING", y: 500, fontName: "bold" }),
      line({ text: "Responses: Partners require $50 million", y: 480 }),
    ]);

    expect(blocks[0]!.number).toBeNull();
    expect(blocks[0]!.heading).toBe("FUNDING");
  });
});
