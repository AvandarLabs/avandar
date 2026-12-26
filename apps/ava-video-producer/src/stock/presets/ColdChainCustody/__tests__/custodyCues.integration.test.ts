/** When containers move and arrive, and what appears because of it. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { PORTS } from "./custodyClearance";
import {
  getFrames,
  INPUTS,
  isCount,
  readContainers,
  readFrame,
  draw,
  getTheme,
  themeNames,
  withoutGlobe,
} from "./custodyStage";
import { getFacts } from "./custodySweep";
import type { Input } from "../ColdChainCustody.schema";

function _getContainerXs(
  options: Readonly<{ frame: number; input: Input; themeName: string }>,
): number[] {
  return readContainers(draw(options)).map(({ x }) => {
    return x;
  });
}

/** Whether a frame has the arrival line or any count. */
function _hasSummary(markup: string): boolean {
  return /data-fact-total=|data-physical-receipt=|data-ledger=/.test(markup);
}

test("each container reaches its stop on its own frame in Classic", () => {
  const input = withoutGlobe(INPUTS.default);
  [
    { stop: 1, contact: 64 },
    { stop: 2, contact: 107 },
  ].forEach(({ stop, contact }) => {
    input.crates.forEach((_, crate) => {
      const at = contact + 2 * crate;
      const [before, on, after] = [at - 1, at, at + 1].map((frame) => {
        return readFrame({ frame, input });
      });
      assert.ok(Math.abs(on.containers[crate].x - PORTS[stop]) <= 1, `f${at}`);
      assert.ok(before.containers[crate].x < on.containers[crate].x);
      assert.equal(
        getFacts({ drawn: before, input, crate, stop }),
        undefined,
        `container ${crate} has facts of stop ${stop} on f${at - 1}`,
      );
      const facts = getFacts({ drawn: on, input, crate, stop });
      assert.ok(facts && facts.opacity >= 0.2, `no facts on f${at}`);
      const rising = getFacts({ drawn: after, input, crate, stop });
      assert.ok(rising && rising.opacity > facts.opacity);
    });
  });
});

test("the last of five containers arrives on f115 in Classic", () => {
  const xs = [114, 115].map((frame) => {
    return _getContainerXs({
      frame,
      input: withoutGlobe(INPUTS.five),
      themeName: "classic",
    });
  });
  assert.ok(xs[0][4] < 740);
  assert.deepEqual(xs[1], [740, 740, 740, 740, 740]);
});

test("the theme's stagger sets how far apart containers arrive", () => {
  const getSpread = (themeName: string): number => {
    const input = withoutGlobe(INPUTS.default);
    const xs = _getContainerXs({ frame: 50, input, themeName });
    return xs[0] - xs[xs.length - 1];
  };
  assert.equal(getSpread("together-stagger"), 0);
  const [normal, wide] = ["classic", "wide-stagger"].map((themeName) => {
    return getSpread(themeName);
  });
  assert.ok(normal > 1);
  assert.ok(wide > normal + 1);
});

themeNames.forEach((themeName) => {
  test(`the setting is complete before anything moves: ${themeName}`, () => {
    const input = withoutGlobe(INPUTS.five);
    const before = readFrame({ frame: 11, input, themeName });
    assert.deepEqual(before.facts, []);
    // Nothing is recorded for a container that is still fading in.
    getFrames({ from: 12, to: 34, step: 4 }).forEach((frame) => {
      const drawn = readFrame({ frame, input, themeName });
      drawn.facts.forEach(({ crateId }) => {
        const band = drawn.ink.find(({ data }) => {
          return data["data-row-band"] === crateId;
        });
        assert.equal(band?.opacity, 1, `facts of ${crateId} on f${frame}`);
      });
    });
    const complete = readFrame({ frame: 35, input, themeName });
    assert.equal(complete.facts.length, input.crates.length);
    complete.facts.forEach(({ opacity }) => {
      assert.equal(opacity, 1);
    });
    [...input.stops, ...input.crates].forEach(({ label }) => {
      const drawn = complete.texts.filter(propEq("label", label));
      assert.ok(drawn.length > 0, label);
      drawn.forEach(({ opacity }) => {
        assert.equal(opacity, 1, label);
      });
    });
    // The marks are explained by the time the first of them is on screen.
    assert.equal(
      complete.texts.filter(({ label }) => {
        return label === input.copy.review;
      })[0]?.opacity,
      1,
    );
  });
});

themeNames.forEach((themeName) => {
  test(`counts come after the last arrival and are whole by f124: ${themeName}`, () => {
    const input = withoutGlobe(INPUTS.five);
    [36, 64, 100, 115].forEach((frame) => {
      const markup = draw({ frame, input, themeName });
      assert.ok(!_hasSummary(markup), `counted on f${frame}`);
    });
    const counts = /data-(?:fact-total|physical-receipt|ledger)="/;
    const starting = readFrame({ frame: 116, input, themeName });
    assert.match(starting.markup, counts);
    const digits = starting.texts.filter(isCount);
    assert.equal(digits.length, 10);
    digits.forEach(({ opacity, label }) => {
      assert.ok(opacity >= 0.2, `${label} is at ${opacity} on f116`);
    });
    readFrame({ frame: 124, input, themeName }).texts.forEach((text) => {
      assert.equal(text.opacity, 1, `${text.label} on f124`);
    });
  });
});

themeNames.forEach((themeName) => {
  test(`unresolved facts light up together and the picture then holds: ${themeName}`, () => {
    const input = withoutGlobe(INPUTS.default);
    const getEmphasis = (frame: number) => {
      return readFrame({ frame, input, themeName }).ink.filter(({ data }) => {
        return "data-exceptions" in data;
      });
    };
    [64, 100, 116, 123, 123.75, 133, 133.25, 150].forEach((frame) => {
      assert.equal(getEmphasis(frame).length, 0, `emphasis on f${frame}`);
    });
    getFrames({ from: 124, to: 132 }).forEach((frame) => {
      const lit = getEmphasis(frame);
      const cells = new Set(
        lit.map(({ data }) => {
          return `${data["data-container"]}-${data["data-stop"]}`;
        }),
      );
      assert.deepEqual([...cells].sort(), [
        "b-clinic",
        "b-vehicle",
        "c-clinic",
        "c-vehicle",
      ]);
      const opacities = new Set(
        lit.map(({ opacity }) => {
          return opacity;
        }),
      );
      assert.equal(opacities.size, 1, "one cell is brighter than another");
      assert.ok([...opacities][0] >= 0.2, `${[...opacities][0]} on f${frame}`);
    });
    assert.ok(getEmphasis(127)[0].opacity === 1);
    const { loopFade } = getTheme(themeName).semantic.motion;
    const settled = draw({ frame: 133, input, themeName });
    getFrames({ from: 134, to: 180 - loopFade.graphic }).forEach((frame) => {
      assert.equal(draw({ frame, input, themeName }), settled, `f${frame}`);
    });
  });
});
