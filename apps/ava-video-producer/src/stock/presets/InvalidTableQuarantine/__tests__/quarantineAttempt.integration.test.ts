/** The attempted row shows outside the cover, and is never let in. */
import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getHandDrawnInkFromMarkup } from "../../../primitives/SteadyShape/__tests__/getHandDrawnInkFromMarkup";
import {
  drawQuarantine,
  getAttemptMarkup,
  getQuarantineFrameFromMarkup,
  getQuarterFrames,
  INPUTS,
  type InputName,
} from "./quarantineStage";
import type { Input } from "../InvalidTableQuarantine.schema";

const BUILT_IN = ["classic", "avandar", "figtree-studio", "inter-studio"];
/** Moving, stopped, staged behind it, committed, opening and at rest. */
const FRAMES = [29, 38, 47, 77, 95, 112, 133, 145, 179];
/** Everything the frame of the table and its shutter are painted in. */
const TABLE_FRAME = { left: 100, bottom: 470 };
/** The dashed outline of the attempted row. */
const OUTLINE = { left: 110, top: 500, right: 630, bottom: 562 };
const FOUR_ROWS = ["A: 2", "B: 4", "C: 3", "D: 5"];
const LONGEST = 18;

function _makeInput({
  rowIndex = 1,
  replacement = "B: 9",
}: Readonly<Partial<Input["attempt"]>>): Input {
  return {
    ...INPUTS.default,
    originalRows: FOUR_ROWS,
    attempt: { rowIndex, replacement, outcome: "failed" },
    reload: { performed: true, rows: FOUR_ROWS },
  };
}

/** Heights the line ends at and its stop spans, once it is stopped. */
function _getStop(markup: string) {
  const attempt = getAttemptMarkup(markup);
  const end = attempt.match(/data-attempt-line="\d"><path d="[^"]* V(\S+) H/);
  const stop = attempt.match(
    /data-attempt-stop="true"><path d="M(\S+) (\S+) v([^"]*)"/,
  );
  assert.ok(end && stop, "the attempt is stopped");
  const [x, top, height] = stop.slice(1).map(Number);
  return { lineY: Number(end[1]), x, top, bottom: top + height };
}

test("the attempt is stopped beside the row it names", () => {
  FOUR_ROWS.forEach((_, rowIndex) => {
    const input = _makeInput({ rowIndex });
    [47, 77, 112, 150].forEach((frame) => {
      const { lineY, top, bottom } = _getStop(drawQuarantine({ frame, input }));
      const rowY = 158 + rowIndex * 70 + 31;
      assert.equal(lineY, rowY, `row ${rowIndex} f${frame}`);
      assert.equal((top + bottom) / 2, rowY, `row ${rowIndex} f${frame}`);
    });
  });
});

BUILT_IN.forEach((themeName) => {
  test(`the attempted value shows whole inside its outline under ${themeName}`, () => {
    ["B: 9", "", " ", "W".repeat(LONGEST), "@".repeat(LONGEST)].forEach(
      (replacement) => {
        FRAMES.forEach((frame) => {
          const label = `"${replacement}" f${frame}`;
          const input = _makeInput({ replacement });
          const markup = drawQuarantine({ frame, input, themeName });
          const attempt = getAttemptMarkup(markup);
          assert.ok(
            attempt.includes(`data-literal-value="${replacement}"`),
            label,
          );
          getDrawnStockPaintFromMarkup(`<svg>${attempt}</svg>`).texts.forEach(
            ({ left, top, right, bottom }) => {
              assert.ok(left > OUTLINE.left && right < OUTLINE.right, label);
              assert.ok(top > OUTLINE.top && bottom < OUTLINE.bottom, label);
            },
          );
        });
      },
    );
  });
});

(Object.keys(INPUTS) as InputName[]).forEach((name) => {
  test(`${name}: the table never holds the attempted value`, () => {
    const { originalRows, reload } = INPUTS[name];
    getQuarterFrames({ from: 0, to: 179 }).forEach((frame) => {
      const markup = drawQuarantine({ frame, input: INPUTS[name] });
      const { rows } = getQuarantineFrameFromMarkup(markup);
      const isCommitted = reload.performed && frame >= 112;
      assert.deepEqual(rows, isCommitted ? reload.rows : originalRows);
    });
  });
});

test("the line only comes closer, and its stop and outcome wait for it", () => {
  const reaches = getQuarterFrames({ from: 29, to: 77 }).map((frame) => {
    const markup = drawQuarantine({ frame, input: INPUTS.default });
    const attempt = getAttemptMarkup(markup);
    const reach = Number(
      attempt.match(/<mask.*?stroke-dasharray="(\S+) 1"/)?.[1],
    );
    const isStopped = attempt.includes("data-attempt-stop");
    assert.equal(isStopped, reach === 1, `f${frame}`);
    const { attemptPath } = getQuarantineFrameFromMarkup(markup);
    assert.equal(attemptPath !== undefined, isStopped, `f${frame}`);
    return reach;
  });
  assert.equal(reaches[0], 0);
  assert.equal(reaches.at(-1), 1);
  reaches.forEach((reach, index) => {
    assert.ok(index === 0 || reach >= reaches[index - 1], `${reach}`);
  });
});

test("the attempted row is seen from f29 on, and only when it is enabled", () => {
  getQuarterFrames({ from: 0, to: 179 }).forEach((frame) => {
    const shown = drawQuarantine({ frame, input: INPUTS.default });
    assert.equal(getAttemptMarkup(shown) !== "", frame >= 29, `f${frame}`);
    const hidden = drawQuarantine({ frame, input: INPUTS["hidden-attempt"] });
    assert.equal(getAttemptMarkup(hidden), "", `f${frame}`);
  });
});

["rough-lines", "wildest-lines"].forEach((themeName) => {
  test(`a hand-drawn attempt stays outside the table under ${themeName}`, () => {
    FOUR_ROWS.forEach((_, rowIndex) => {
      const input = _makeInput({ rowIndex });
      const markup = drawQuarantine({ frame: 77, input, themeName });
      const lines = getHandDrawnInkFromMarkup(getAttemptMarkup(markup));
      assert.ok(lines.length > 0, "the theme draws by hand");
      lines.forEach(({ points, left, bottom }) => {
        assert.ok(left > 45 && bottom < 570, `${left} ${bottom}`);
        // One line runs beside the table and below it, so its points tell.
        points.forEach(({ x, y }) => {
          const isOutside =
            x < TABLE_FRAME.left - 6 || y > TABLE_FRAME.bottom + 20;
          assert.ok(isOutside, `${x} ${y}`);
        });
      });
    });
  });
});
