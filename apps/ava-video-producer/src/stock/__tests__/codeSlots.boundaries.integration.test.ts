import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import legacyTextBudgets from "../../../tests/fixtures/legacyTextBudgets.json";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { StockGraphic } from "../StockGraphic/StockGraphic";
import { createGraphicTextPatch } from "../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { exerciseBatch01Paint } from "./batch01Paint.fixtures";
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

test("Classic Scan Lines uses the frozen Courier budget even with an Arial field role", () => {
  const preset = "scan-lines";
  const budget = legacyTextBudgets.find(propEq("preset", preset));
  assert.ok(budget);
  assert.deepEqual(budget.paths, ["fields.*"]);
  const input = stockContracts[preset].defaultInput;
  const patches = [
    createGraphicTextPatch({ field: { family: "arial", size: 55 } }),
  ];
  const text = "W".repeat(20);
  const admitted = exerciseBatch01Paint(
    { preset, input: { ...input, fields: [text] } },
    patches,
    150,
    "classic",
  );
  assert.equal(
    admitted.report.ok,
    true,
    JSON.stringify(admitted.report.issues),
  );
  const field = admitted.report.layouts["stock:scan-lines::fields.0"]?.slot;
  assert.ok(field?.policy === "single-line");
  assert.equal(field.role.fontId, "arial");
  assert.deepEqual(field.classicReference, {
    fontId: budget.mono ? "courier" : "arial",
    fontSize: budget.fontSize,
    width: budget.width,
  });
  assert.match(admitted.draw(), />W{20}<\/text>/u);

  const rejected = exerciseBatch01Paint(
    { preset, input: { ...input, fields: [`Ŵ${text.slice(1)}`] } },
    patches,
    150,
    "classic",
  );
  assert.equal(rejected.report.ok, false);
  assert.partialDeepStrictEqual(rejected.report.issues, [
    {
      slotId: "fields.0",
      field: "input.fields.0",
      reason: "word-overflow",
      required: 229,
      available: budget.width,
    },
  ]);
  assert.throws(rejected.draw, /fields\.0: word-overflow/u);
});

test("the same twenty Scan Lines characters fit JetBrains Mono and overflow Inter", () => {
  const preset = "scan-lines";
  const request = {
    preset,
    input: { ...stockContracts[preset].defaultInput, fields: ["Ŵ".repeat(20)] },
  } satisfies StockRequest;
  const withFace = (family: string) => {
    return exerciseBatch01Paint(
      request,
      [
        { fontSizes: { xl: "45px" } },
        createGraphicTextPatch({ field: { family, lineHeight: 1.5 } }),
      ],
      150,
      "figtree-studio",
    );
  };
  const mono = withFace("jetbrainsMono");
  assert.equal(mono.report.ok, true, JSON.stringify(mono.report.issues));
  assert.match(mono.draw(), /data-text-slot="fields\.0"/u);
  const inter = withFace("inter");
  assert.equal(inter.report.ok, false);
  assert.partialDeepStrictEqual(inter.report.issues, [
    {
      slotId: "fields.0",
      field: "input.fields.0",
      reason: "word-overflow",
      fontId: "inter",
    },
  ]);
  assert.throws(inter.draw, /fields\.0: word-overflow/u);
});

test("Scan Lines reports the narrow JetBrains line height on the authored field", () => {
  const rejected = exerciseBatch01Paint(
    { preset: "scan-lines" },
    [
      createGraphicTextPatch({
        field: { family: "jetbrainsMono", lineHeight: 1.3 },
      }),
    ],
    150,
    "figtree-studio",
  );
  assert.equal(rejected.report.ok, false);
  assert.partialDeepStrictEqual(rejected.report.issues, [
    {
      slotId: "fields.0",
      field: "input.fields.0",
      reason: "line-overlap",
    },
  ]);
  assert.throws(rejected.draw, /fields\.0: line-overlap/u);
});

test("Scan Lines retains authored field length and single-line validation", () => {
  const { inputSchema, defaultInput } = stockContracts["scan-lines"];
  ["X".repeat(21), "bad\nline", "bad\tline"].forEach((field) => {
    assert.equal(
      inputSchema.safeParse({ ...defaultInput, fields: [field] }).success,
      false,
    );
  });
});
