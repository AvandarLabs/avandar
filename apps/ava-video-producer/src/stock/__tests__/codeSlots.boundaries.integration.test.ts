import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { stockContracts } from "../registry/stockContracts";
import { StockGraphic } from "../StockGraphic/StockGraphic";
import { getRenderedTextFitReport } from "../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { getCodeSource, getCodeReport, renderCode } from "./codeSlots.fixtures";
import type { StockRequest } from "../contracts/StockContract.types";

const SCAN_LINES_PRESET = "scan-lines";
const MAX_FIELD_CHARACTERS = 20;
const FIRST_FIELD_SLOT_ID = "fields.0";
const FIELD_TEXT_ROLE = "field";

function _input(text: string) {
  return { ...stockContracts[SCAN_LINES_PRESET].defaultInput, fields: [text] };
}

test(`${SCAN_LINES_PRESET} uses a real scoped face boundary without a hidden classic gate`, () => {
  const input = _input("Ŵ".repeat(MAX_FIELD_CHARACTERS));
  const capability = stockContracts[SCAN_LINES_PRESET].textLayout;
  assert.ok(capability);
  assert.equal(capability.structuralSchema.safeParse(input).success, true);
  assert.equal(
    stockContracts[SCAN_LINES_PRESET].inputSchema.safeParse(input).success,
    false,
  );
  assert.equal(
    getCodeReport(SCAN_LINES_PRESET, input, getCodeSource("jetbrainsMono")).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return renderCode(SCAN_LINES_PRESET, input, getCodeSource("jetbrainsMono"));
  });
  const report = getCodeReport(
    SCAN_LINES_PRESET,
    input,
    getCodeSource("inter"),
  );
  assert.equal(report.ok, false);
  assert.equal(report.issues[0].slotId, FIRST_FIELD_SLOT_ID);
  assert.equal(report.issues[0].reason, "word-overflow");
  assert.throws(() => {
    return renderCode(SCAN_LINES_PRESET, input, getCodeSource("inter"));
  }, /word-overflow/);
});
test(`${SCAN_LINES_PRESET} rejects partial, malformed, overlength and unsupported script with source identity`, () => {
  const capability = stockContracts[SCAN_LINES_PRESET].textLayout;
  assert.ok(capability);
  [
    {},
    null,
    { ...stockContracts[SCAN_LINES_PRESET].defaultInput, extra: true },
    _input("X".repeat(MAX_FIELD_CHARACTERS + 1)),
    _input("bad\nline"),
    _input("bad\tline"),
  ].forEach((invalid) => {
    assert.equal(capability.structuralSchema.safeParse(invalid).success, false);
    assert.throws(() => {
      return getCodeReport(SCAN_LINES_PRESET, invalid);
    });
  });
  const report = getCodeReport(SCAN_LINES_PRESET, _input("אב"));
  assert.equal(report.ok, false);
  assert.equal(report.issues[0].slotId, FIRST_FIELD_SLOT_ID);
  assert.equal(report.issues[0].reason, "unsupported-sequence");
  const source = getCodeSource();
  const theme = makeResolvedVideoThemeFromSource(source);
  assert.deepEqual(
    parseStockInput({ preset: SCAN_LINES_PRESET, theme }),
    stockContracts[SCAN_LINES_PRESET].defaultInput,
  );
  assert.notEqual(
    parseStockInput({ preset: SCAN_LINES_PRESET, theme }),
    parseStockInput({ preset: SCAN_LINES_PRESET, theme }),
  );
});
test(`${SCAN_LINES_PRESET} exposes the same scoped role failure before drawing`, () => {
  const source = getScopedVideoThemeSource({
    outer: getCodeSource(),
    inner: {
      patches: [
        {
          fontSizes: { oversize: "200px", "4xl": "200px", xl: "200px" },
          other: {
            video: {
              semantic: {
                text: {
                  graphic: {
                    [FIELD_TEXT_ROLE]: { size: "$fontSizes.oversize" },
                  },
                },
              },
            },
          },
        },
      ],
    },
  });
  const report = getCodeReport(
    SCAN_LINES_PRESET,
    stockContracts[SCAN_LINES_PRESET].defaultInput,
    source,
  );
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return issue.slotId === FIRST_FIELD_SLOT_ID;
    }),
  );
  assert.throws(
    () => {
      return renderCode(
        SCAN_LINES_PRESET,
        stockContracts[SCAN_LINES_PRESET].defaultInput,
        source,
      );
    },
    new RegExp(FIRST_FIELD_SLOT_ID.replaceAll(".", "\\.")),
  );
});
test(`${SCAN_LINES_PRESET} preserves the explicit JetBrains 1.3 rejection`, () => {
  const report = getCodeReport(
    SCAN_LINES_PRESET,
    stockContracts[SCAN_LINES_PRESET].defaultInput,
    getCodeSource("jetbrainsMono", 1.3),
  );
  assert.equal(report.ok, false);
  assert.equal(report.issues[0].reason, "line-overlap");
});
test(`${SCAN_LINES_PRESET} declares every fully painted label when its shape switch is disabled`, () => {
  const fixture = stockContracts[SCAN_LINES_PRESET].fixtures.find(
    propEq("id", "changed"),
  );
  assert.ok(fixture);
  [0, 60, 179].forEach((frame) => {
    const report = getCodeReport(SCAN_LINES_PRESET, fixture.input);
    assert.deepEqual(
      [
        ...renderCode(
          SCAN_LINES_PRESET,
          fixture.input,
          getCodeSource(),
          frame,
        ).matchAll(/data-text-slot="([^"]+)"/g),
      ].map((spanMatch) => {
        return spanMatch[1];
      }),
      Object.keys(report.layouts),
    );
  });
});

test("the frozen Scan Lines width policy remains exact in Classic", () => {
  const rows: Array<{
    preset: string;
    paths: string[];
    fontSize: number;
    width: number;
    mono: boolean;
  }> = JSON.parse(
    readFileSync(
      new URL(
        "../../../tests/fixtures/legacyTextBudgets.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const source = VideoThemeSnapshots.toSource({
    snapshot: undefined,
    overrideIds: [],
  });
  stockContracts[SCAN_LINES_PRESET].fixtures.forEach((fixture) => {
    assert.equal(
      getCodeReport(SCAN_LINES_PRESET, fixture.input, source).ok,
      true,
    );
    assert.doesNotThrow(() => {
      return renderCode(SCAN_LINES_PRESET, fixture.input, source);
    });
  });
  const row = rows.find(propEq("preset", SCAN_LINES_PRESET));
  assert.ok(row);
  const report = getCodeReport(
    SCAN_LINES_PRESET,
    stockContracts[SCAN_LINES_PRESET].defaultInput,
    source,
  );
  const matches = Object.values(report.layouts).filter(({ slot }) => {
    return (
      slot.policy === "single-line" &&
      slot.classicReference &&
      row.paths.includes(
        slot.fieldPath
          .map((part) => {
            return typeof part === "number" ? "*" : part;
          })
          .join("."),
      )
    );
  });
  assert.ok(matches.length, `${SCAN_LINES_PRESET}/${row.paths}`);
  matches.forEach(({ slot }) => {
    assert.equal(slot.policy, "single-line");
    if (slot.policy === "single-line") {
      assert.deepEqual(slot.classicReference, {
        fontId: row.mono ? "courier" : "arial",
        fontSize: row.fontSize,
      });
      assert.equal(slot.width, row.width);
    }
  });
});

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
