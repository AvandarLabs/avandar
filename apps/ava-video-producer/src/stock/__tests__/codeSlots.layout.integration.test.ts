import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getCodeFocusLineLayout } from "../presets/CodeFocus/getCodeFocusTextSlots";
import { getScanLinesFieldSlot } from "../presets/ScanLines/getScanLinesTextSlots";
import { getTerminalPromptLayout } from "../presets/TerminalType/getTerminalPromptLayout";
import { getTerminalPromptSlots } from "../presets/TerminalType/getTerminalTypeTextSlots";
import { stockContracts } from "../registry/stockContracts";
import { getCodeSource, getCodeReport, renderCode } from "./codeSlots.fixtures";

function _transformed() {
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
                    field: { transform: "uppercase", letterSpacing: 0.04 },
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
test("terminal caret and source-atomic reveal follow complete-run spaces, NFC, case expansion and arrows", () => {
  const source = _transformed();
  const theme = makeResolvedVideoThemeFromSource(source);
  const input = {
    ...stockContracts["terminal-type"].defaultInput,
    command: " e\u0301 ß ↦ ",
  };
  const slot = getTerminalPromptSlots({ input, theme }).command;
  const measured = getStockTextLayoutFromSlot(slot);
  assert.ok(measured.ok && measured.value.profile === "generic");
  const run = measured.value.layout.lines[0].run;
  assert.equal(run.text, " É SS ↦ ");
  assert.ok(
    run.graphemes.some((group) => {
      return group.text === "↦" && group.source.fontId !== run.source.fontId;
    }),
  );
  for (
    let visibleLength = 0;
    visibleLength <= input.command.length;
    visibleLength += 1
  ) {
    const layout = getTerminalPromptLayout({ input, theme, visibleLength });
    const groups = run.graphemes.filter((group) => {
      return group.end <= visibleLength;
    });
    const last = groups.at(-1);
    assert.equal(layout.caret.x, 134 + (last ? last.x + last.advance : 0));
    assert.equal(layout.command.text, input.command.slice(0, last?.end ?? 0));
    const prefix = getStockTextLayoutFromSlot(layout.command);
    assert.ok(prefix.ok && prefix.value.profile === "generic");
    assert.deepEqual(prefix.value.layout.lines[0]?.run.graphemes ?? [], groups);
  }
  assert.equal(
    getTerminalPromptLayout({ input, theme, visibleLength: 2 }).command.text,
    " ",
  );
});
test("adjacent code tokens retain full-run offsets and atomic source ranges across token boundaries", () => {
  const source = _transformed();
  const theme = makeResolvedVideoThemeFromSource(source);
  const codeTokens = [
    { text: " e", color: "$color.text" },
    { text: "\u0301 ß", color: "$color.accent" },
    { text: " ↦ ", color: "$color.text" },
  ] as const;
  const line = getCodeFocusLineLayout({
    codeTokens: [...codeTokens],
    index: 0,
    theme,
  });
  const measured = getStockTextLayoutFromSlot(line.slot);
  assert.ok(measured.ok && measured.value.profile === "generic");
  const run = measured.value.layout.lines[0].run;
  assert.equal(line.slot.text, " e\u0301 ß ↦ ");
  assert.deepEqual(
    line.tokens.map(({ start, end }) => {
      return [start, end];
    }),
    [
      [0, 2],
      [2, 5],
      [5, 8],
    ],
  );
  const input = {
    ...stockContracts["code-focus"].defaultInput,
    lines: [[...codeTokens]],
    highlight: [0],
  };
  const markup = renderCode("code-focus", input, source);
  const spans = [
    ...markup.matchAll(
      /data-code-token="([^"]+)" data-source-start="(\d+)" data-source-end="(\d+)" x="([^"]+)"[^>]*>(.*?)<\/tspan>/g,
    ),
  ];
  assert.equal(spans.length, run.graphemes.length);
  spans.forEach((span, index) => {
    const group = run.graphemes[index];
    assert.equal(Number(span[2]), group.start);
    assert.equal(Number(span[3]), group.end);
    assert.equal(Number(span[4]), 144 + group.x);
    assert.equal(span[5], group.text);
    const token = line.tokens.find((entry) => {
      return entry.start <= group.start && entry.end > group.start;
    });
    assert.equal(span[1], token?.tokenId);
  });
});
test("the last scan row uses the panel edge without reserving an unpainted separator", () => {
  const theme = makeResolvedVideoThemeFromSource(getCodeSource());
  const slot = getScanLinesFieldSlot({
    text: "field",
    index: 5,
    theme,
    isLast: true,
  });
  assert.ok(slot.availableBounds);
  assert.equal(
    slot.availableBounds.y + slot.availableBounds.height,
    486 -
      (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2,
  );
});
test("rough generic code geometry fails explicitly while classic remains supported", () => {
  for (const preset of ["code-focus", "terminal-type", "scan-lines"] as const) {
    const source = getScopedVideoThemeSource({
      outer: getCodeSource(),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  sketch: {
                    box: { roughness: 2, bowing: 2, seed: 1, randomness: 1 },
                  },
                },
              },
            },
          },
        ],
      },
    });
    const report = getCodeReport(
      preset,
      stockContracts[preset].defaultInput,
      source,
    );
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return issue.reason === "unsupported-geometry";
      }),
    );
    assert.throws(() => {
      return renderCode(preset, stockContracts[preset].defaultInput, source);
    }, /unsupported-geometry/);
  }
});

test("first scan row uses the panel interior without inventing a preceding separator", () => {
  const theme = makeResolvedVideoThemeFromSource(getCodeSource());
  const slot = getScanLinesFieldSlot({
    text: "field",
    index: 0,
    theme,
    isLast: false,
  });
  assert.equal(
    slot.availableBounds?.y,
    142 +
      (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2,
  );
});

test("terminal prompt clearance ends at the first step even when the divider changes", () => {
  const source = getScopedVideoThemeSource({
    outer: getCodeSource(),
    inner: {
      patches: [
        { components: { CodeWindow: { defaultProps: { dividerWidth: 8 } } } },
      ],
    },
  });
  const theme = makeResolvedVideoThemeFromSource(source);
  const slot = getTerminalPromptSlots({
    input: stockContracts["terminal-type"].defaultInput,
    theme,
  }).command;
  assert.equal(
    (slot.availableBounds?.y ?? 0) + (slot.availableBounds?.height ?? 0),
    245,
  );
});

test("middle scan rows clear the painted lower edge of their preceding separator", () => {
  const theme = makeResolvedVideoThemeFromSource(getCodeSource());
  const slot = getScanLinesFieldSlot({
    text: "field",
    index: 1,
    theme,
    isLast: false,
  });
  assert.equal(
    slot.availableBounds?.y,
    207 + (theme.semantic.stroke.hairline * theme.semantic.stroke.scale) / 2,
  );
});
