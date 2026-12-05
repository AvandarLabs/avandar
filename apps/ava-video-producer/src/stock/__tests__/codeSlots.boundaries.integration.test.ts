import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { StockGraphic } from "../StockGraphic/StockGraphic";
import { getRenderedTextFitReport } from "../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { getCodeSource } from "./codeSlots.fixtures";
import type { StockRequest } from "../contracts/StockContract.types";

test("code structural validation retains joined original UTF16 limits and highlight references", () => {
  const schema = stockContracts["code-focus"].inputSchema;
  const complete = {
    ...stockContracts["code-focus"].defaultInput,
    lines: [
      [
        { text: "x".repeat(27), color: "$color.text" },
        { text: "x".repeat(27), color: "$color.accent" },
      ],
    ],
    highlight: [0],
  };
  assert.equal(schema.safeParse(complete).success, true);
  assert.equal(
    schema.safeParse({
      ...complete,
      lines: [
        [
          complete.lines[0][0],
          { ...complete.lines[0][1], text: "x".repeat(28) },
        ],
      ],
    }).success,
    false,
  );
  assert.equal(
    schema.safeParse({
      ...complete,
      lines: [[{ text: "e\u0301".repeat(28), color: "$color.text" }]],
    }).success,
    false,
  );
  assert.equal(
    schema.safeParse({ ...complete, highlight: [1] }).success,
    false,
  );
});

function _getTransformedCodeSource() {
  return getScopedVideoThemeSource({
    outer: getCodeSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: {
                    code: { transform: "uppercase", letterSpacing: 0.04 },
                  },
                },
              },
            },
          },
        },
      ],
    },
  });
}

function _getCodeTokenSpans(markup: string) {
  return [
    ...markup.matchAll(
      /<tspan data-code-token="([^"]+)"([^>]*)>(.*?)<\/tspan>/g,
    ),
  ].map(([, tokenId, attrs, content]) => {
    const attributes = ["data-source-start", "data-source-end", "x", "fill"];
    return [
      tokenId,
      ...attributes.map((attribute) => {
        return attrs.match(new RegExp(` ${attribute}="([^"]+)"`))?.[1];
      }),
      content,
    ];
  });
}

test("Code Focus keeps color ownership, source offsets and positions across a split grapheme", () => {
  const preset = "code-focus";
  const codeTokens = [
    { text: " e", color: "#aabbcc" },
    { text: "\u0301 ß", color: "#ccddee" },
    { text: " ↦ ", color: "#aabbcc" },
  ];
  const request = {
    preset,
    input: {
      ...stockContracts[preset].defaultInput,
      lines: [codeTokens],
      highlight: [0],
    },
  } satisfies StockRequest;
  const source = _getTransformedCodeSource();
  const report = getRenderedTextFitReport({
    request,
    outerSource: source,
    frames: [150],
  });
  const paintedLine = report.layouts["lines.0"];
  assert.ok(paintedLine?.profile === "generic");
  assert.equal(paintedLine.slot.text, " e\u0301 ß ↦ ");
  const run = paintedLine.layout.lines[0].run;
  assert.equal(run.text, " É SS ↦ ");
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(StockGraphic, { ...request, frame: 150 }),
    }),
  );
  const tokenRanges = [
    [0, 2],
    [2, 5],
    [5, 8],
  ];
  const expected = run.graphemes.map((group) => {
    const tokenIndex = tokenRanges.findIndex(([start, end]) => {
      return start <= group.start && group.start < end;
    });
    return [
      `lines.0.tokens.${tokenIndex}`,
      String(group.start),
      String(group.end),
      String(144 + group.x),
      codeTokens[tokenIndex].color,
      group.text,
    ];
  });
  assert.deepEqual(_getCodeTokenSpans(markup), expected);
});
