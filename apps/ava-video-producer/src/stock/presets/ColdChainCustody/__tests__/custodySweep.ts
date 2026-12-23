import assert from "node:assert/strict";
import test from "node:test";
import { assertPaintStandsFree, PORTS } from "./custodyClearance";
import {
  getFrames,
  getTheme,
  INPUTS,
  isEmphasis,
  readFrame,
  themeNames,
  withoutGlobe,
  type CustodyFrame,
  type DrawnFacts,
  type InputName,
} from "./custodyStage";
import type { Input } from "../ColdChainCustody.schema";

/** The last frame of the last arrival, whatever the theme. */
const LATEST_ARRIVAL = 115;

type SweepOptions = Readonly<{
  themeName: string;
  inputName: InputName;
  step: number;
}>;

/** One frame of a sweep. */
type SweptFrame = Readonly<{ frame: number; drawn: CustodyFrame }>;

/** Every frame of one input from just before the first leg to the hold. */
type Sweep = Readonly<{ input: Input; name: string; frames: SweptFrame[] }>;

/** The facts of one container at one stop, or undefined without any. */
export function getFacts({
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

/** Draws every frame in which something on the route changes. */
export function readSweep({ themeName, inputName, step }: SweepOptions): Sweep {
  const input = withoutGlobe(INPUTS[inputName]);
  return {
    input,
    name: `${themeName} ${inputName}`,
    frames: getFrames({ from: 34, to: 134, step }).map((frame) => {
      return { frame, drawn: readFrame({ frame, input, themeName }) };
    }),
  };
}

/** Containers only move on, and never past the last stop. */
function _assertContainersMoveOn({ name, frames }: Sweep): void {
  frames.forEach(({ frame, drawn }, index) => {
    const previous = frames[Math.max(0, index - 1)].drawn.containers;
    drawn.containers.forEach(({ x }, crate) => {
      const place = `${name} container ${crate} f${frame}`;
      assert.ok(x >= previous[crate].x - 1e-9, `${place} moves back`);
      assert.ok(x <= PORTS[2] + 1e-9, `${place} passes the last stop`);
    });
  });
}

/** Checks every arrival against its facts, frame by frame. */
export function assertFactsFollowArrivals(sweep: Sweep): void {
  const { input, name, frames } = sweep;
  _assertContainersMoveOn(sweep);
  input.crates.forEach((_, crate) => {
    [1, 2].forEach((stop) => {
      const arrival = frames.find(({ drawn }) => {
        return drawn.containers[crate].x >= PORTS[stop] - 1e-9;
      })?.frame;
      const place = `${name} container ${crate} at stop ${stop}`;
      assert.ok(arrival !== undefined, `${place} never arrives`);
      assert.ok(stop === 1 || arrival <= LATEST_ARRIVAL, `${place} ${arrival}`);
      frames.forEach(({ frame, drawn }) => {
        const facts = getFacts({ drawn, input, crate, stop });
        const { opacity = 0 } = facts ?? {};
        const isDue = frame >= arrival;
        assert.equal(facts !== undefined, isDue, `${place} on f${frame}`);
        assert.ok(!isDue || opacity >= 0.2, `${place}: ${opacity} f${frame}`);
        assert.ok(
          frame < arrival + 6 || opacity === 1,
          `${place} is not complete on f${frame}`,
        );
      });
    });
  });
}

/** Every container rests on the way, and sets out on its cue. */
function _assertContainersRest({ input, name, frames }: Sweep): void {
  input.crates.forEach((_, crate) => {
    const still = frames.filter(({ drawn }) => {
      return Math.abs(drawn.containers[crate].x - PORTS[1]) < 1e-9;
    }).length;
    assert.ok(still >= 14, `${name}: ${crate} rests ${still} frames`);
  });
  // Both legs start on their cue, whatever curve the theme names.
  const getStart = (cue: number): number => {
    return frames.find(({ frame }) => {
      return frame === cue;
    })!.drawn.containers[0].x;
  };
  assert.equal(getStart(35), PORTS[0]);
  assert.ok(getStart(36) > PORTS[0], "nothing moves on f36");
  assert.ok(getStart(40) > PORTS[0] + 1, "hardly moved by f40");
}

/**
 * Draws the tightest input there is on every frame under each theme, and
 * checks its movement and the space around everything it paints.
 */
export function testEveryFrame(names: readonly string[]): void {
  names.forEach((themeName) => {
    // Drawn by the first test that needs it, and gone after the last.
    const drawn: { sweep?: Sweep } = {};
    const getSweep = (): Sweep => {
      drawn.sweep ??= readSweep({ themeName, inputName: "five", step: 1 });
      return drawn.sweep;
    };

    test(`every frame is drawn with numbers: ${themeName}`, () => {
      getSweep().frames.forEach(({ frame, drawn: { markup } }) => {
        assert.doesNotMatch(markup, /NaN|Infinity|undefined/, `f${frame}`);
      });
    });

    test(`facts wait for their container and answer it at once: ${themeName}`, () => {
      assertFactsFollowArrivals(getSweep());
    });

    test(`every container rests at the transport stop: ${themeName}`, () => {
      _assertContainersRest(getSweep());
    });

    test(`nothing that is painted touches anything else: ${themeName}`, () => {
      const { input, name, frames } = getSweep();
      drawn.sweep = undefined;
      frames.forEach(({ frame, drawn: painted }) => {
        const isLit = frame >= 124 && frame < 133;
        assert.equal(painted.ink.some(isEmphasis), isLit, `f${frame}`);
        assertPaintStandsFree({
          drawn: painted,
          input,
          name: `${name} f${frame}`,
        });
      });
    });
  });
}

/** Whether a theme keeps the timing of Classic. */
function _hasClassicMotion(themeName: string): boolean {
  const [own, classic] = [themeName, "classic"].map((name) => {
    return JSON.stringify(getTheme(name).semantic.motion);
  });
  return own === classic;
}

/** Themes that change how the picture looks, and not when. */
export const LOOK_THEMES = themeNames.filter(_hasClassicMotion);

/** Themes that change when things happen. */
export const MOTION_THEMES = themeNames.filter((themeName) => {
  return !_hasClassicMotion(themeName);
});
