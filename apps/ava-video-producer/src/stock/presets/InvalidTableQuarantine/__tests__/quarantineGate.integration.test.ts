/** Nothing is readable from f15 until the shutter is clear of new rows. */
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
/** Half of the outline drawn on the edge of a row and of the shutter. */
const OUTLINE = 0.5;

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
  test(`${name}: an opaque shutter covers the whole table from f28 to f121`, () => {
    const closing = getQuarterFrames({ from: 14, to: 28 }).map((frame) => {
      return _getFrame({ name, frame }).shutter?.bottom ?? TABLE.top;
    });
    assert.equal(closing[4], TABLE.top, "still open on f15");
    closing.forEach((bottom, index) => {
      assert.ok(index === 0 || bottom >= closing[index - 1]);
    });
    getQuarterFrames({ from: 28, to: 121 }).forEach((frame) => {
      const { shutter, isShutterOpaque } = _getFrame({ name, frame });
      assert.deepEqual(shutter, TABLE, `f${frame}`);
      assert.ok(isShutterOpaque, `f${frame}`);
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
      assert.ok(
        !drawQuarantine({ frame, input: INPUTS[name] }).match(
          /data-attempt-outcome="[^"]*"><path[^>]* opacity=/,
        ),
        `f${frame}`,
      );
    });
  });
});

RELOADED.forEach((name) => {
  test(`${name}: the replacement is staged behind the shutter, f78 to f111`, () => {
    assert.deepEqual(_getFrame({ name, frame: 77 }).incoming, []);
    const { rows } = INPUTS[name].reload;
    getQuarterFrames({ from: 78, to: 111.75 }).forEach((frame) => {
      const { incoming, isReloadLabelShown } = _getFrame({ name, frame });
      assert.equal(incoming.length, rows.length, `f${frame}`);
      incoming.forEach((box) => {
        assert.ok(box.left >= TABLE.left && box.top >= TABLE.top);
        assert.ok(box.right <= TABLE.right + OUTLINE);
        assert.ok(box.bottom <= TABLE.bottom);
      });
      assert.ok(!isReloadLabelShown, `f${frame}`);
    });
    const markup = drawQuarantine({ frame: 95, input: INPUTS[name] });
    assert.ok(
      markup.indexOf("data-replacement-sheet") <
        markup.indexOf("data-read-shutter"),
      "the shutter is painted over the sheet",
    );
  });
});

RELOADED.forEach((name) => {
  test(`${name}: every row is replaced once, at f112, with its label`, () => {
    const { rows } = INPUTS[name].reload;
    [112, 121, 130, 150].forEach((frame) => {
      const committed = _getFrame({ name, frame });
      assert.deepEqual(committed.rows, rows, `f${frame}`);
      assert.deepEqual(committed.incoming, [], `f${frame}`);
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
      assert.ok(!current.isReadable || !current.shutter, `f${current.frame}`);
      const isOpen = current.frame >= 145;
      assert.equal(current.isReadable, isOpen, `f${current.frame}`);
      assert.equal(current.isRouteOpen, isOpen, `f${current.frame}`);
      assert.equal(current.isReloadConfirmed, isOpen, `f${current.frame}`);
    });
    assert.deepEqual(opening[0].shutter, TABLE, "still closed on f122");
    assert.equal(_getFrame({ name, frame: 144 }).shutter, undefined);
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
      assert.deepEqual(current.incoming, [], `f${frame}`);
    });
  });
});
