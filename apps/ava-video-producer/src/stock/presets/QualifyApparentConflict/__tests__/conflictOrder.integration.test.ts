/** The question, both claims with their contexts, then what joins them. */
import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import {
  getMark,
  getWord,
  getWords,
  INPUTS,
  makeElement,
  readFrame,
  themeNames,
  type ConflictFrame,
  type InputName,
} from "./conflictStage";

const READ = new Map<string, ConflictFrame>();
const { default: DEFAULT } = INPUTS;
const { statements, openingLabel, qualifier, connectorLabel } = DEFAULT;

function _read({
  frame,
  themeName,
  name = "default",
}: Readonly<{
  frame: number;
  themeName: string;
  name?: InputName;
}>): ConflictFrame {
  const key = `${name} ${themeName} ${frame}`;
  const read =
    READ.get(key) ?? readFrame({ frame, themeName, input: INPUTS[name] });
  READ.set(key, read);
  return read;
}

/** Whole frames of a step, and quarter frames around its ends. */
function _getStepFrames({
  from,
  to,
}: Readonly<{ from: number; to: number }>): number[] {
  const whole = Array.from({ length: to - from + 1 }, (_, index) => {
    return from + index;
  });
  return [...whole, from + 0.25, from + 0.5, to - 0.5, to - 0.25].sort(
    (first, second) => {
      return first - second;
    },
  );
}

function _getOpacity({
  label,
  ...options
}: Readonly<{ frame: number; themeName: string; label: string }>): number {
  return getWord(_read(options), label)?.opacity ?? 0;
}

themeNames.forEach((themeName) => {
  test(`the question stands over two empty panels under ${themeName}`, () => {
    const before = _read({ frame: 11.75, themeName });
    assert.deepEqual(getWords(before), []);
    assert.deepEqual(before.panels, []);
    assert.ok(
      _getOpacity({ frame: 12, themeName, label: openingLabel }) >= 0.3,
    );
    [12, 25, 25.75].forEach((frame) => {
      const read = _read({ frame, themeName });
      assert.equal(read.panels.length, 2, `f${frame}`);
      assert.deepEqual(
        getWords(read).map(({ label }) => {
          return label;
        }),
        [openingLabel],
      );
    });
    assert.equal(_getOpacity({ frame: 25, themeName, label: openingLabel }), 1);
    assert.equal(getMark(_read({ frame: 25, themeName })).opacity, 1);
  });
});

themeNames.forEach((themeName) => {
  test(`no claim is readable without its context under ${themeName}`, () => {
    _getStepFrames({ from: 26, to: 77 }).forEach((frame) => {
      const read = _read({ frame, themeName });
      statements.forEach(({ claim, context }) => {
        assert.equal(
          getWord(read, claim)?.opacity,
          getWord(read, context)?.opacity,
          `f${frame}`,
        );
      });
    });
    assert.ok(
      _getOpacity({ frame: 26, themeName, label: statements[0].claim }) >= 0.3,
    );
    [44, 77, 104, 149].forEach((frame) => {
      statements.forEach(({ claim, context }) => {
        assert.equal(_getOpacity({ frame, themeName, label: claim }), 1);
        assert.equal(_getOpacity({ frame, themeName, label: context }), 1);
      });
    });
  });
});

themeNames.forEach((themeName) => {
  test(`the panels move apart from f45 to f77 only under ${themeName}`, () => {
    const getGap = (frame: number): number => {
      const [first, second] = _read({ frame, themeName }).panels;
      return second.left - first.right;
    };
    assert.equal(getGap(26), getGap(44));
    const gaps = [44.75, ..._getStepFrames({ from: 45, to: 77 })].map(getGap);
    gaps.slice(1).forEach((gap, index) => {
      assert.ok(gap > gaps[index]);
    });
    assert.ok(gaps[gaps.length - 1] - gaps[0] >= 20);
    [78, 100, 125, 128, 149].forEach((frame) => {
      assert.deepEqual(
        _read({ frame, themeName }).panels,
        _read({ frame: 77, themeName }).panels,
      );
    });
  });
});

themeNames.forEach((themeName) => {
  test(`the mark is gone before the divider starts under ${themeName}`, () => {
    [48, 77, 87].forEach((frame) => {
      assert.equal(getMark(_read({ frame, themeName })).opacity, 1);
    });
    assert.ok(getMark(_read({ frame: 88, themeName })).opacity < 1);
    [12, 48, 60, 69, 77, 88, 96, 98, 99, 99.75].forEach((frame) => {
      assert.equal(_read({ frame, themeName }).divider, undefined, `f${frame}`);
    });
    [99, 99.75, 100, 108, 149].forEach((frame) => {
      assert.equal(getMark(_read({ frame, themeName })).opacity, 0);
    });
    const heights = _getStepFrames({ from: 100, to: 110 }).map((frame) => {
      const { divider } = _read({ frame, themeName });
      assert.ok(divider, `f${frame}`);
      return divider.bottom - divider.top;
    });
    assert.ok(heights[0] >= 4);
    heights.slice(1).forEach((height, index) => {
      assert.ok(height >= heights[index]);
    });
    assert.deepEqual(
      _read({ frame: 149, themeName }).divider,
      _read({ frame: 110, themeName }).divider,
    );
  });
});

themeNames.forEach((themeName) => {
  test(`no divider is ever drawn without being asked under ${themeName}`, () => {
    [12, 48, 60, 77, 90, 100, 104, 108, 124, 149].forEach((frame) => {
      const { divider, markup } = _read({ frame, themeName, name: "changed" });
      assert.equal(divider, undefined, `f${frame}`);
      assert.doesNotMatch(markup, /data-context-divider/);
    });
  });
});

themeNames.forEach((themeName) => {
  test(`the brace, then its words, then the title leaves under ${themeName}`, () => {
    [100, 104, 104.75].forEach((frame) => {
      assert.equal(_read({ frame, themeName }).brace, undefined, `f${frame}`);
    });
    assert.ok(_read({ frame: 105, themeName }).brace);
    [100, 105, 113, 113.75].forEach((frame) => {
      assert.equal(_getOpacity({ frame, themeName, label: qualifier }), 0);
      assert.equal(_getOpacity({ frame, themeName, label: connectorLabel }), 0);
    });
    [qualifier, connectorLabel].forEach((label) => {
      assert.ok(_getOpacity({ frame: 114, themeName, label }) >= 0.3);
      assert.equal(_getOpacity({ frame: 124, themeName, label }), 1);
      assert.equal(_getOpacity({ frame: 149, themeName, label }), 1);
    });
    assert.equal(
      _getOpacity({ frame: 124, themeName, label: openingLabel }),
      1,
    );
    const leaving = _getOpacity({ frame: 125, themeName, label: openingLabel });
    assert.ok(leaving > 0 && leaving < 1);
    assert.equal(
      _getOpacity({ frame: 128, themeName, label: openingLabel }),
      0,
    );
  });
});

themeNames.forEach((themeName) => {
  test(`nothing changes from f128 to the loop fade under ${themeName}`, () => {
    const held = _read({ frame: 128, themeName }).markup;
    [129, 135, 142, 149, 150].forEach((frame) => {
      assert.equal(_read({ frame, themeName }).markup, held);
    });
  });
});

test("the theme's curve, tempo and stagger still govern the conflict", () => {
  const getPanel = (themeName: string): number => {
    return _read({ frame: 60, themeName }).panels[1].left;
  };
  const getSecond = (themeName: string): number => {
    return _getOpacity({ frame: 33, themeName, label: statements[1].claim });
  };
  assert.notEqual(getPanel("slow-start"), getPanel("classic"));
  assert.notEqual(getSecond("fast-tempo"), getSecond("classic"));
  assert.notEqual(getSecond("together-stagger"), getSecond("classic"));
});

test("a mounted conflict seeks like a fresh one", async (context) => {
  const tree = mountInDom(context);
  for (const frame of [20, 128, 45, 99, 100, 114, 40, 150, 105, 88, 0]) {
    const element = makeElement({ frame, input: DEFAULT });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }
});
