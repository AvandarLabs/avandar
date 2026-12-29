/** The two authored values stand on one edge, with their blanks marked. */
import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getSourceWithThemePatch } from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { DEFAULT_INPUT } from "../PipelineStepSplice.fixtures";
import { draw, INPUTS, makeElement } from "./spliceStage";
import type { Input } from "../PipelineStepSplice.schema";

/** The painted characters of one value and the x of its first one. */
function _readValue({
  input,
  isOutput,
  frame = 150,
  themeName,
}: Readonly<{
  input: Input;
  isOutput: boolean;
  frame?: number;
  themeName?: string;
}>): { painted: string; x: number; raw: string } {
  const markup = draw({ frame, input, themeName });
  const name = isOutput ? "output" : "input";
  const group = markup.match(
    new RegExp(`<g data-preview-${name}="([^"]*)">(<text[\\s\\S]*?</text>)`),
  );
  assert.ok(group, `No ${name} value at f${frame}`);
  const [, raw, text] = group;
  assert.ok(text.includes(`aria-label="${raw}"`));
  return {
    raw,
    painted: text.replace(/<[^>]*>/g, ""),
    x: Number(text.match(/ x="([^"]*)"/)?.[1]),
  };
}

function _withValue(value: string): Input {
  return {
    ...DEFAULT_INPUT,
    preview: { ...DEFAULT_INPUT.preview, inputValue: value },
  };
}

["classic", "avandar", "figtree-studio", "inter-studio"].forEach(
  (themeName) => {
    test(`both values start at one x and show two marks before, none after under ${themeName}`, () => {
      const input = DEFAULT_INPUT;
      const before = _readValue({
        input,
        isOutput: false,
        frame: 117,
        themeName,
      });
      const after = _readValue({
        input,
        isOutput: true,
        frame: 117,
        themeName,
      });
      assert.equal(before.painted, "··Bay A");
      assert.equal(before.raw, "  Bay A");
      assert.equal(after.painted, "Bay A");
      assert.equal(after.raw, "Bay A");
      assert.equal(before.x, 88);
      assert.equal(after.x, 88);
    });
  },
);

test("edge blanks, tabs and breaks are marked and inner spaces stay plain", () => {
  const { whitespace: input } = INPUTS;
  assert.equal(_readValue({ input, isOutput: false }).painted, "··A⇥B↵C··");
  assert.equal(_readValue({ input, isOutput: true }).painted, "A  B⇥C↵");
  Object.entries({
    "": "",
    "   ": "···",
    "a  b": "a  b",
    " a b ": "·a b·",
    "a\r\nb": "a␍↵b",
    "\u00a0a": "·a",
  }).forEach(([value, painted]) => {
    assert.equal(
      _readValue({ input: _withValue(value), isOutput: false }).painted,
      painted,
      JSON.stringify(value),
    );
  });
  const letters = "界 ".repeat(15);
  assert.equal(
    _readValue({ input: _withValue(letters), isOutput: false }).painted,
    `${letters.slice(0, 29)}·`,
  );
  const joined = "é👩‍🔬".repeat(4);
  assert.equal(
    _readValue({ input: _withValue(joined), isOutput: false }).painted,
    joined,
  );
});

/** The fills of a value's spaces between words, and the value's own. */
function _readSpaceFills({
  value,
  themeName,
}: Readonly<{ value: string; themeName: string }>): {
  own: string;
  spaces: string[];
} {
  const input = _withValue(value);
  const markup = draw({ frame: 150, input, themeName });
  const [, attributes, spans] = markup.match(
    /<g data-preview-input=[^>]*><text([^>]*)>([\s\S]*?)<\/text>/,
  )!;
  const own = attributes.match(/ fill="([^"]*)"/)![1];
  const painted = [...spans.matchAll(/(?:<tspan([^>]*)>)?([^<]+)/g)];
  return {
    own,
    spaces: painted.flatMap(([, span, text]) => {
      const fill = span?.match(/ fill="([^"]*)"/)?.[1] ?? own;
      return / /.test(text) ? [fill] : [];
    }),
  };
}

["classic", "avandar", "figtree-studio", "inter-studio"].forEach(
  (themeName) => {
    test(`a space between words keeps the value's color under ${themeName}`, () => {
      ["a  b", "  Bay A", " two or three "].forEach((value) => {
        const { own, spaces } = _readSpaceFills({ value, themeName });
        assert.ok(spaces.length > 0, `${value}: no inner space`);
        spaces.forEach((fill) => {
          assert.equal(fill, own, value);
        });
      });
    });
  },
);

test("the marks are quieter than the value they stand in", () => {
  ["classic", "inter-studio"].forEach((themeName) => {
    const markup = draw({ frame: 150, input: DEFAULT_INPUT, themeName });
    const [, text] = markup.match(
      /<g data-preview-input=[^>]*>(<text[\s\S]*?<\/text>)/,
    )!;
    const [, valueColor] = text.match(/<text[^>]* fill="([^"]*)"/)!;
    const marks = [...text.matchAll(/<tspan([^>]*)>·+<\/tspan>/g)];
    assert.ok(marks.length > 0, themeName);
    marks.forEach(([, attributes]) => {
      const [, color] = attributes.match(/fill="([^"]*)"/) ?? [];
      assert.ok(color && color !== valueColor, `${themeName}: ${color}`);
    });
  });
});

test("the values are measured before the preview opens", () => {
  const report = getRenderedTextFitReport({
    request: {
      preset: "pipeline-step-splice",
      schemaVersion: 1,
      input: INPUTS.whitespace,
    },
    outerSource: getSourceWithThemePatch("classic", {}),
    frames: [36],
  });
  assert.ok(
    report.layouts["preview.inputValue"],
    "the hidden preview is not measured",
  );
});

test("seeking in one mounted tree draws what a fresh tree draws", async (context) => {
  const tree = mountInDom(context);
  const frames = [0, 23, 60, 86, 99, 150, 110, 86, 64, 39, 12, 165, 30];
  await frames.reduce(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: INPUTS.changed });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
