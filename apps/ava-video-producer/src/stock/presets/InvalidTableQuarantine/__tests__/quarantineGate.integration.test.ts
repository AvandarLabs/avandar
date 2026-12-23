/** Nothing is readable from f15 until the shutter is clear at f145. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  drawQuarantine,
  getQuarantineFrameFromMarkup,
  getQuarterFrames,
  INPUTS,
  type InputName,
  type QuarantineFrame,
} from "./quarantineStage";

const NAMES = Object.keys(INPUTS) as InputName[];
const RELOADED = NAMES.filter((name) => {
  return INPUTS[name].reload.performed;
});
const BLOCKED = NAMES.filter((name) => {
  return !INPUTS[name].reload.performed;
});
/** Everything the rows of the table can be painted in. */
const TABLE = { left: 110, top: 155, right: 630, bottom: 455 };

function _getFrame({
  name,
  frame,
}: Readonly<{ name: InputName; frame: number }>): QuarantineFrame {
  return getQuarantineFrameFromMarkup(
    drawQuarantine({ frame, input: INPUTS[name] }),
  );
}

NAMES.forEach((name) => {
  test(`${name}: both labels and the route block together at f15`, () => {
    const { labels } = INPUTS[name];
    const at = (frame: number) => {
      const markup = drawQuarantine({ frame, input: INPUTS[name] });
      const { isReadable, isRouteOpen } = getQuarantineFrameFromMarkup(markup);
      return {
        isReadable,
        isRouteOpen,
        isBlockedNamed: markup.includes(`aria-label="${labels.blocked}"`),
        isInvalidNamed: markup.includes(`aria-label="${labels.invalid}"`),
      };
    };
    // Dense repeats one text in every label, so only its gate can be read.
    const isDense = name === "dense";
    assert.deepEqual(at(14), {
      isReadable: true,
      isRouteOpen: true,
      isBlockedNamed: isDense,
      isInvalidNamed: isDense,
    });
    assert.deepEqual(at(15), {
      isReadable: false,
      isRouteOpen: false,
      isBlockedNamed: true,
      isInvalidNamed: true,
    });
  });
});

NAMES.forEach((name) => {
  test(`${name}: no value is painted while reads are blocked`, () => {
    getQuarterFrames({ from: 0, to: 179 }).forEach((frame) => {
      const { isReadable, rows, values, withheldWidths, numIncoming } =
        _getFrame({ name, frame });
      const label = `f${frame}`;
      assert.equal(isReadable, values.length > 0, label);
      assert.deepEqual(values, isReadable ? rows : [], label);
      const numWithheld = isReadable ? 0 : rows.length + numIncoming;
      assert.equal(withheldWidths.length, numWithheld, label);
      // A bar as long as its value, or none for an empty one, would tell.
      assert.ok(new Set(withheldWidths).size <= 1, label);
    });
  });
});

NAMES.forEach((name) => {
  test(`${name}: an opaque shutter covers the whole table from f28 to f121`, () => {
    const closing = getQuarterFrames({ from: 14, to: 28 }).map((frame) => {
      return _getFrame({ name, frame }).shutter?.bottom ?? TABLE.top;
    });
    assert.equal(closing[4], TABLE.top, "still open on f15");
    closing.forEach((bottom, index) => {
      assert.ok(index === 0 || bottom >= closing[index - 1]);
    });
    getQuarterFrames({ from: 28, to: 121 }).forEach((frame) => {
      const { shutter, contents } = _getFrame({ name, frame });
      assert.deepEqual(shutter, TABLE, `f${frame}`);
      assert.equal(contents, undefined, `f${frame}`);
    });
  });
});

NAMES.forEach((name) => {
  test(`${name}: nothing of the table is painted where the shutter is`, () => {
    getQuarterFrames({ from: 0, to: 179 }).forEach((frame) => {
      const { shutter, contents } = _getFrame({ name, frame });
      const { top, bottom } = contents ?? { top: 455, bottom: 455 };
      assert.ok(!shutter || top >= shutter.bottom, `f${frame}: ${top}`);
      assert.ok(shutter || top <= TABLE.top, `f${frame}: ${top}`);
      assert.ok(Math.abs(bottom - TABLE.bottom) < 1e-9, `f${frame}: ${bottom}`);
    });
  });
});

NAMES.forEach((name) => {
  test(`${name}: the attempt shows only when enabled, from f29 to the end`, () => {
    const { showAttempt, originalRows, attempt } = INPUTS[name];
    const before = _getFrame({ name, frame: 28 });
    assert.equal(before.attemptPath, undefined);
    assert.deepEqual(before.rows, originalRows);
    const during = _getFrame({ name, frame: 29 });
    assert.equal(during.attemptPath !== undefined, showAttempt);
    assert.equal(
      during.rows[attempt.rowIndex],
      showAttempt ? attempt.replacement : originalRows[attempt.rowIndex],
    );
    [77, 112, 145, 179].forEach((frame) => {
      const { attemptPath } = _getFrame({ name, frame });
      assert.equal(attemptPath, during.attemptPath, `f${frame}`);
    });
  });
});

NAMES.forEach((name) => {
  test(`${name}: the attempt steps back only for a reload that can be read`, () => {
    const { showAttempt, reload } = INPUTS[name];
    const opacities = getQuarterFrames({ from: 29, to: 179 }).map((frame) => {
      return { frame, opacity: _getFrame({ name, frame }).attemptOpacity };
    });
    const rest = showAttempt && reload.performed ? 0.4 : 1;
    opacities.forEach(({ frame, opacity }, index) => {
      const label = `f${frame}: ${opacity}`;
      assert.ok(index === 0 || opacity <= opacities[index - 1].opacity, label);
      assert.ok(frame > 122 || opacity === 1, label);
      assert.ok(Math.abs(opacity - rest) < 1e-9 || frame < 145, label);
    });
  });
});

RELOADED.forEach((name) => {
  test(`${name}: the replacement is staged behind the shutter, f78 to f111`, () => {
    assert.equal(_getFrame({ name, frame: 77 }).numIncoming, 0);
    const { rows } = INPUTS[name].reload;
    getQuarterFrames({ from: 78, to: 111.75 }).forEach((frame) => {
      const { contents, numIncoming, isReloadLabelShown } = _getFrame({
        name,
        frame,
      });
      assert.equal(numIncoming, rows.length, `f${frame}`);
      assert.equal(contents, undefined, `f${frame}`);
      assert.ok(!isReloadLabelShown, `f${frame}`);
    });
    const markup = drawQuarantine({ frame: 95, input: INPUTS[name] });
    const contents = markup.slice(markup.indexOf("data-table-contents"));
    assert.match(contents, /data-replacement-sheet/, "the clip holds it");
  });
});

RELOADED.forEach((name) => {
  test(`${name}: every row is replaced once, at f112, with its label`, () => {
    const { rows } = INPUTS[name].reload;
    [112, 121, 130, 150].forEach((frame) => {
      const committed = _getFrame({ name, frame });
      assert.deepEqual(committed.rows, rows, `f${frame}`);
      assert.equal(committed.numIncoming, 0, `f${frame}`);
      assert.ok(committed.isReloadLabelShown, `f${frame}`);
    });
    assert.equal(_getFrame({ name, frame: 144 }).isReloadConfirmed, false);
  });
});

RELOADED.forEach((name) => {
  test(`${name}: the shutter only rises, and reads open once it is gone`, () => {
    const opening = getQuarterFrames({ from: 122, to: 179 }).map((frame) => {
      return { frame, ..._getFrame({ name, frame }) };
    });
    opening.forEach((current, index) => {
      const bottom = current.shutter?.bottom ?? TABLE.top;
      const last = opening[index - 1]?.shutter?.bottom ?? TABLE.bottom;
      assert.ok(index === 0 || !opening[index - 1].shutter || bottom <= last);
      assert.equal(current.isReadable, !current.shutter, `f${current.frame}`);
      const isOpen = current.frame >= 145;
      assert.equal(current.isReadable, isOpen, `f${current.frame}`);
      assert.equal(current.isRouteOpen, isOpen, `f${current.frame}`);
      assert.equal(current.isReloadConfirmed, isOpen, `f${current.frame}`);
    });
    assert.deepEqual(opening[0].shutter, TABLE, "still closed on f122");
    assert.ok(_getFrame({ name, frame: 144.75 }).shutter, "not yet clear");
    assert.equal(_getFrame({ name, frame: 145 }).shutter, undefined);
  });
});

BLOCKED.forEach((name) => {
  test(`${name}: without a reload the table stays blocked to the end`, () => {
    getQuarterFrames({ from: 28, to: 179 }).forEach((frame) => {
      const current = _getFrame({ name, frame });
      assert.deepEqual(current.shutter, TABLE, `f${frame}`);
      assert.ok(!current.isReadable && !current.isRouteOpen, `f${frame}`);
      assert.ok(!current.isReloadLabelShown, `f${frame}`);
      assert.ok(!current.isReloadConfirmed, `f${frame}`);
      assert.equal(current.numIncoming, 0, `f${frame}`);
    });
  });
});
