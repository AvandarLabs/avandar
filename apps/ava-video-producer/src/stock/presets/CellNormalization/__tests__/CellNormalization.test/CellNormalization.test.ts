import assert from "node:assert/strict";
import test from "node:test";
import { registerStockPresetAssertions } from "../../../../../../tests/helpers/registerStockPresetAssertions";
import { cellNormalizationContract as contract } from "../../CellNormalization.contract";
import {
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
} from "../../CellNormalization.fixtures";
import { inputSchema, type Input } from "../../CellNormalization.schema";
import { CellNormalizationTestState } from "./CellNormalizationTestState";

const {
  getComparisonHeadingsFollowActualOriginalDenseGeometry:
    _getComparisonHeadingsFollowActualOriginalDenseGeometry,
  render: _render,
  visibleTexts: _visibleTexts,
  markedText: _markedText,
  renderRow: _renderRow,
  assertHoldOwnership: _assertHoldOwnership,
} = CellNormalizationTestState;

registerStockPresetAssertions({
  contract,
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  render: _render,
  excludedTextFields: ["id", "comparison"],
  getVisibleTexts: ({ input }) => {
    return _visibleTexts(input);
  },
});

test("only changed cells switch into authored replacements while row anchors stay fixed", () => {
  fixtures.forEach(({ input }) => {
    const setup = _render({ frame: 36, input });
    const hold = _render({ frame: 150, input });
    const changed = input.rows.filter((row) => {
      return row.before !== row.after;
    });
    assert.equal(
      (hold.match(/data-edit-bracket=/g) ?? []).length,
      changed.length,
    );
    const rowPositions = (markup: string) => {
      return [
        ...markup.matchAll(/data-cleanup-row="([^"]*)" transform="([^"]*)"/g),
      ].map((match) => {
        return match.slice(1);
      });
    };
    assert.deepEqual(rowPositions(setup), rowPositions(hold));
    assert.equal(rowPositions(hold).length, input.rows.length);
    changed.forEach((row) => {
      assert.ok(!setup.includes(`data-replacement="${row.id}"`));
      assert.ok(hold.includes(`data-replacement="${row.id}"`));
      assert.ok(!hold.includes(`data-before-cell="${row.id}"`));
    });
    assert.doesNotMatch(setup, /data-original-rail=/u);
    if (input.comparison === "side-rail") {
      assert.match(
        hold,
        new RegExp(`d="M496 142V${224 + 88 * (input.rows.length - 1)}"`, "u"),
      );
    } else {
      assert.doesNotMatch(hold, /data-original-rail=/u);
    }
  });
});

test("data values keep actual spaces, tabs, breaks and empty strings with visual marks on or off", () => {
  const input = fixtures[4].input;
  [true, false].forEach((showWhitespace) => {
    return ["side-rail", "inline-ghost"].forEach((comparison) => {
      const held = _render({
        frame: 150,
        input: {
          ...input,
          showWhitespace,
          comparison: comparison as Input["comparison"],
        },
      });
      input.rows.forEach((row) => {
        assert.ok(held.includes(`aria-label="${row.before}"`));
        assert.ok(held.includes(`data-original-value="${row.before}"`));
      });
      assert.equal(held.includes("·"), showWhitespace);
      assert.equal(held.includes("⇥"), showWhitespace);
      assert.equal(held.includes("↵"), showWhitespace);
      assert.match(held, /xml:space="preserve"/);
    });
  });
  const composite = _render({ frame: 150, input: fixtures[3].input });
  assert.ok(composite.includes("12 (40)"));
  assert.doesNotMatch(composite, /data-edit-bracket="composite"/);
});

test("comparison headings follow actual original, result and edit lanes at setup and hold", () => {
  const { dense } = _getComparisonHeadingsFollowActualOriginalDenseGeometry();
  [DEFAULT_INPUT, dense].forEach((source) => {
    return ["side-rail", "inline-ghost"].forEach((comparison) => {
      return [true, false].forEach((showEditLabels) => {
        const input: Input = {
          ...source,
          comparison: comparison as Input["comparison"],
          showEditLabels,
        };
        const setup = _render({ frame: 36, input });
        assert.doesNotMatch(setup, /data-cleanup-label="result"/u);
        const before = CellNormalizationTestState.labeledText({
          markup: setup,
          role: "original",
          placement: "primary",
        });
        assert.equal(before.copy, input.columnLabels.original);
        assert.equal(before.opacity, 1);
        const first = _markedText({
          markup: _renderRow({ input, index: 0, frame: 36 }),
          marker: "before-cell",
        });
        assert.equal(before.x, first.x);
        assert.equal(first.copy, input.rows[0].before);
        const firstRow = _renderRow({ input, index: 0, frame: 36 });
        assert.doesNotMatch(
          firstRow,
          /data-original-value=|data-edit-explanation=/u,
        );
        _assertHoldOwnership(input);
      });
    });
  });
});

test("retained originals precede the discrete title and value changes", () => {
  (["side-rail", "inline-ghost"] as const).forEach((comparison) => {
    const input = inputSchema.parse({ ...DEFAULT_INPUT, comparison });
    const at = (frame: number) => {
      return _render({ frame, input });
    };
    assert.equal(
      (at(59).match(/data-label-placement="primary"/gu) ?? []).length,
      1,
    );
    assert.match(
      at(59),
      /data-cleanup-label="original" data-label-placement="primary"/u,
    );
    assert.match(
      at(60),
      /data-cleanup-label="result" data-label-placement="primary"/u,
    );
    assert.doesNotMatch(at(60), /data-replacement=|data-change-mark=/u);
    assert.match(at(61), /data-change-mark=/u);
    assert.match(at(36), /data-whitespace-key=/u);
    assert.equal(at(107), at(165));
  });
});

test("simple deletions and case changes mark only their source glyphs", () => {
  const mark = (frame: number) => {
    return _render({ frame }).match(
      /data-change-mark="range"[^>]*>(.*?)<\/g>/u,
    )?.[1];
  };
  const leading = mark(61);
  const casing = mark(84);
  assert.ok(leading);
  assert.ok(casing);
  assert.equal((leading.match(/<rect\b/gu) ?? []).length, 1);
  assert.match(leading, /x="88"/u);
  assert.equal((casing.match(/<rect\b/gu) ?? []).length, 2);
  assert.match(casing, /x="88"/u);
  assert.doesNotMatch(_render({ frame: 107 }), /data-change-mark=/u);
});

test("ambiguous, combining, bidi and multiline edits use one whole-cell mark and one raw value", () => {
  [
    ["aab", "ab"],
    ["Cafe\u0301", "Café"],
    ["אב", "אג"],
    ["a\nb", "ab"],
    ["", "a"],
  ].forEach(([before, after]) => {
    const input = inputSchema.parse({
      ...DEFAULT_INPUT,
      rows: [
        { ...DEFAULT_INPUT.rows[0], before, after },
        DEFAULT_INPUT.rows[2],
      ],
    });
    const marked = _renderRow({ input, index: 0, frame: 61 });
    assert.match(marked, /data-change-mark="cell"/u);
    assert.doesNotMatch(marked, /data-replacement=/u);
    assert.equal(
      _markedText({
        markup: _renderRow({ input, index: 0, frame: 106 }),
        marker: "replacement",
      }).copy,
      after,
    );
  });
});

test("a five-row table leaves room for the key with every whitespace mark", () => {
  const { dense } = _getComparisonHeadingsFollowActualOriginalDenseGeometry();
  const [row, ...otherRows] = dense.rows;
  const input = inputSchema.parse({
    ...dense,
    rows: [{ ...row, before: " A\tB\nC\rD" }, ...otherRows],
  });
  (["side-rail", "inline-ghost"] as const).forEach((comparison) => {
    const markup = _render({ frame: 150, input: { ...input, comparison } });
    const key = markup.match(
      /data-whitespace-key="marks"[^>]*>(.*?)<\/g>/u,
    )?.[1];
    assert.ok(key);
    ["· space", "⇥ tab", "↵ new line", "␍ carriage return"].forEach(
      (legend) => {
        assert.ok(key.includes(`>${legend}</tspan>`), legend);
      },
    );
    assert.equal((key.match(/y="593"/gu) ?? []).length, 4);
  });
});
