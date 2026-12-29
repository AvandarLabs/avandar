/** The cache answers, reads only what is missing, and grows in one commit. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import {
  drawCache,
  getCacheFrameFromMarkup,
  getMissingIdsFromInput,
  getQuarterFrames,
  INPUTS,
  type CacheFrame,
  type InputName,
} from "./cacheStage";

const NAMES = Object.keys(INPUTS) as InputName[];
const COLUMN_WIDTH = 168;
const TABLE_LEFT = 60;

function _getFrame({
  name,
  frame,
}: Readonly<{ name: InputName; frame: number }>): CacheFrame {
  return getCacheFrameFromMarkup(drawCache({ frame, input: INPUTS[name] }));
}

function _hasPhase({
  name,
  frame,
  phase,
}: Readonly<{
  name: InputName;
  frame: number;
  phase: "before" | "after";
}>): boolean {
  return drawCache({ frame, input: INPUTS[name] }).includes(
    `data-cache-phase="${phase}"`,
  );
}

/** How much of the first request's route is drawn, from 0 to 1. */
function _getRouteProgress(frame: number): number {
  const offset = drawCache({ frame, input: INPUTS.default }).match(
    /data-requested-column="name"><path[^>]*stroke-dashoffset="([^"]*)"/,
  )?.[1];
  return offset === undefined ? 0 : 1 - Number(offset);
}

NAMES.forEach((name) => {
  test(`${name}: the first request leads only to the headings it asks for`, () => {
    const { columnIds } = INPUTS[name].requests[0];
    assert.deepEqual(_getFrame({ name, frame: 28 }).requestedIds, []);
    [42, 50, 60].forEach((frame) => {
      assert.deepEqual(_getFrame({ name, frame }).requestedIds, columnIds);
    });
    assert.deepEqual(_getFrame({ name, frame: 61 }).requestedIds, []);
  });
});

test("the first route arrives at f41 and its check follows at f42", () => {
  assert.equal(_getRouteProgress(29), 0);
  assert.ok(_getRouteProgress(40) < 1);
  assert.equal(_getRouteProgress(41), 1);
  assert.deepEqual(
    _getFrame({ name: "default", frame: 41 }).checkedRequests,
    [],
  );
  [42, 100, 128].forEach((frame) => {
    assert.deepEqual(
      _getFrame({ name: "default", frame }).checkedRequests,
      [0],
    );
  });
});

NAMES.forEach((name) => {
  test(`${name}: only the missing columns wait, each where it will be added`, () => {
    const missingIds = getMissingIdsFromInput(INPUTS[name]);
    const numCached = INPUTS[name].cachedColumnIds.length;
    assert.deepEqual(_getFrame({ name, frame: 60 }).missingRouteIds, []);
    assert.deepEqual(
      _getFrame({ name, frame: 62 }).missingRouteIds,
      missingIds,
    );
    assert.deepEqual(_getFrame({ name, frame: 78 }).pending, []);
    [79, 88, 96, 110, 128].forEach((frame) => {
      const { pending } = _getFrame({ name, frame });
      assert.deepEqual(pending.map(prop("id")), missingIds, `f${frame}`);
      pending.forEach(({ id, left, right }, index) => {
        const columnLeft = TABLE_LEFT + (numCached + index) * COLUMN_WIDTH;
        assert.ok(left > columnLeft, `${id} at f${frame}`);
        assert.ok(right < columnLeft + COLUMN_WIDTH, `${id} at f${frame}`);
      });
    });
  });
});

NAMES.forEach((name) => {
  test(`${name}: the table only widens while nothing is added to it`, () => {
    const cached = _getFrame({ name, frame: 0 });
    const numMissing = getMissingIdsFromInput(INPUTS[name]).length;
    const frames = getQuarterFrames({ from: 90, to: 128.75 }).map((frame) => {
      return { frame, ..._getFrame({ name, frame }) };
    });
    frames.forEach(
      ({ frame, tableWidth, columnIds, checkedRequests }, index) => {
        assert.deepEqual(columnIds, cached.columnIds, `f${frame}`);
        assert.deepEqual(checkedRequests, [0], `f${frame}`);
        assert.ok(_hasPhase({ name, frame, phase: "before" }), `f${frame}`);
        assert.ok(frame > 97 || tableWidth === cached.tableWidth, `f${frame}`);
        assert.ok(index === 0 || tableWidth >= frames[index - 1].tableWidth);
      },
    );
    assert.equal(
      frames[frames.length - 1].tableWidth,
      cached.tableWidth + numMissing * COLUMN_WIDTH,
    );
  });
});

NAMES.forEach((name) => {
  test(`${name}: every change lands together at f129`, () => {
    const input = INPUTS[name];
    const before = _getFrame({ name, frame: 128 });
    const after = _getFrame({ name, frame: 129 });
    const missingIds = getMissingIdsFromInput(input);
    assert.deepEqual(after.columnIds, [...before.columnIds, ...missingIds]);
    assert.deepEqual(after.pending, []);
    assert.deepEqual(after.missingRouteIds, []);
    assert.deepEqual(after.checkedRequests, [0, 1]);
    assert.ok(_hasPhase({ name, frame: 128, phase: "before" }));
    assert.ok(_hasPhase({ name, frame: 129, phase: "after" }));
    assert.deepEqual(
      [before.notation, after.notation],
      input.showSetNotation ? ["R₂ ∖ C", "C ∪ R₂"] : [undefined, undefined],
    );
    missingIds.forEach((id) => {
      assert.doesNotMatch(after.columns[id], /opacity="0?\.\d/, id);
      assert.equal(
        after.columns[id],
        _getFrame({ name, frame: 150 }).columns[id],
        `${id} is finished as it lands`,
      );
    });
  });
});

NAMES.forEach((name) => {
  test(`${name}: the cached columns never move or change`, () => {
    const cached = _getFrame({ name, frame: 0 }).columns;
    [28, 50, 79, 97, 112.5, 128, 129, 140, 179].forEach((frame) => {
      const { columns } = _getFrame({ name, frame });
      Object.entries(cached).forEach(([id, markup]) => {
        assert.equal(columns[id], markup, `${id} at f${frame}`);
      });
    });
  });
});

test("the order of a request's columns does not change the picture", () => {
  const inOrder = INPUTS["two-new"];
  const reversed = INPUTS["two-new-reversed"];
  [70, 90, 110, 129, 150].forEach((frame) => {
    assert.equal(
      drawCache({ frame, input: reversed }),
      drawCache({ frame, input: inOrder }),
      `f${frame}`,
    );
  });
});

test("a waiting column's heading is already where the table will hold it", () => {
  const getHeading = (frame: number): string | undefined => {
    return drawCache({ frame, input: INPUTS.default }).match(
      /<text[^>]*aria-label="Items"[^>]*>.*?<\/text>/,
    )?.[0];
  };
  assert.ok(getHeading(79));
  assert.equal(getHeading(79), getHeading(128));
  assert.equal(getHeading(128), getHeading(150));
});

test("the picture is still from f146 to the loop fade", () => {
  (["default", "dense"] as const).forEach((name) => {
    const settled = drawCache({ frame: 146, input: INPUTS[name] });
    [146.25, 150, 160, 167].forEach((frame) => {
      assert.equal(drawCache({ frame, input: INPUTS[name] }), settled);
    });
  });
});

test("the outline around what was added fades from f129 and is gone at f146", () => {
  const getOpacity = (frame: number): number => {
    const outline = drawCache({ frame, input: INPUTS.default }).match(
      /<rect data-cache-added="true"[^>]*>/,
    )?.[0];
    return outline ? Number(outline.match(/ opacity="([^"]*)"/)?.[1]) : 0;
  };
  assert.equal(getOpacity(128), 0);
  assert.equal(getOpacity(129), 1);
  assert.ok(getOpacity(138) < 1 && getOpacity(138) > 0);
  assert.equal(getOpacity(146), 0);
});
