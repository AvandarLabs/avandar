/** When containers move and arrive, and what appears because of it. */
import assert from "node:assert/strict";
import test from "node:test";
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
  type CustodyFrame,
  type DrawnFacts,
  type InputName,
} from "./custodyStage";
import type { Input } from "../ColdChainCustody.schema";

/** The three stops from left to right. */
const PORTS = [280, 510, 740];
/** The last frame of the last arrival, whatever the theme. */
const LATEST_ARRIVAL = 115;

function _getFacts({
  drawn,
  input,
  crate,
  stop,
}: Readonly<{
  drawn: CustodyFrame;
  input: Input;
  crate: number;
  stop: number;
}>): DrawnFacts | undefined {
  return drawn.facts.find(({ crateId, stopId }) => {
    return (
      crateId === input.crates[crate].id && stopId === input.stops[stop].id
    );
  });
}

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
        _getFacts({ drawn: before, input, crate, stop }),
        undefined,
        `container ${crate} has facts of stop ${stop} on f${at - 1}`,
      );
      const facts = _getFacts({ drawn: on, input, crate, stop });
      assert.ok(facts && facts.opacity >= 0.2, `no facts on f${at}`);
      const rising = _getFacts({ drawn: after, input, crate, stop });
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

/** Checks every arrival of one input against its facts, frame by frame. */
function _assertFactsFollowArrivals({
  themeName,
  inputName,
  step,
}: Readonly<{ themeName: string; inputName: InputName; step: number }>): void {
  const input = withoutGlobe(INPUTS[inputName]);
  const arrivals = new Map<string, number>();
  let previous = input.crates.map(() => {
    return PORTS[0];
  });
  getFrames({ from: 34, to: 122, step }).forEach((frame) => {
    const drawn = readFrame({ frame, input, themeName });
    drawn.containers.forEach(({ x }, crate) => {
      const place = `${themeName} ${inputName} container ${crate} f${frame}`;
      assert.ok(x >= previous[crate] - 1e-9, `${place} moves back`);
      assert.ok(x <= PORTS[2] + 1e-9, `${place} passes the last stop`);
      [1, 2].forEach((stop) => {
        const facts = _getFacts({ drawn, input, crate, stop });
        const key = `${crate}-${stop}`;
        if (x < PORTS[stop] - 1e-9) {
          assert.equal(facts, undefined, `${place} has facts of stop ${stop}`);
          return;
        }
        assert.ok(facts, `${place} has no facts of stop ${stop}`);
        assert.ok(facts.opacity >= 0.2, `${place} shows ${facts.opacity}`);
        const since = frame - (arrivals.get(key) ?? frame);
        arrivals.set(key, arrivals.get(key) ?? frame);
        if (since >= 6) {
          assert.equal(facts.opacity, 1, `${place} is not complete`);
        }
      });
    });
    previous = drawn.containers.map(({ x }) => {
      return x;
    });
  });
  input.crates.forEach((_, crate) => {
    const last = arrivals.get(`${crate}-2`);
    assert.ok(last !== undefined && last <= LATEST_ARRIVAL, `${last}`);
  });
}

themeNames.forEach((themeName) => {
  test(`facts wait for their container and answer it at once: ${themeName}`, () => {
    _assertFactsFollowArrivals({ themeName, inputName: "five", step: 1 });
  });
});

["classic", "reversing-travel", "overshooting-travel", "fast-tempo"].forEach(
  (themeName) => {
    test(`facts wait for their container between frames: ${themeName}`, () => {
      _assertFactsFollowArrivals({
        themeName,
        inputName: "changed",
        step: 0.25,
      });
    });
  },
);

themeNames.forEach((themeName) => {
  test(`every container rests at the transport stop: ${themeName}`, () => {
    const input = withoutGlobe(INPUTS.five);
    const poses = getFrames({ from: 36, to: 115 }).map((frame) => {
      return _getContainerXs({ frame, input, themeName });
    });
    input.crates.forEach((_, crate) => {
      const still = poses.filter((xs) => {
        return Math.abs(xs[crate] - PORTS[1]) < 1e-9;
      }).length;
      assert.ok(still >= 14, `container ${crate} rests ${still} frames`);
    });
    // Both legs start on their cue, whatever curve the theme names.
    const starts = getFrames({ from: 35, to: 40 }).map((frame) => {
      return _getContainerXs({ frame, input, themeName })[0];
    });
    assert.equal(starts[0], PORTS[0]);
    assert.ok(starts[1] > PORTS[0], "nothing moves on f36");
    assert.ok(starts[5] > PORTS[0] + 1, "hardly moved by f40");
  });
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
      const drawn = complete.texts.filter((text) => {
        return text.label === label;
      });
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
