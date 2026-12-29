/** What the default clock shows, and when: cause first, amount after. */
import assert from "node:assert/strict";
import test from "node:test";
import { fixtures } from "../ContourSedimentRetention.fixtures";
import { assertStewardInView } from "./assertStewardInView";
import {
  assertCauseBeforeAmount,
  EXIT_X,
  getAmountsFromInput,
  getSedimentCuesFromClip,
} from "./sedimentCues";
import {
  drawSediment,
  getFrames,
  getSedimentFacts,
  INPUTS,
  type SedimentFacts,
} from "./sedimentStage";
import type { Input } from "../ContourSedimentRetention.schema";

/** Every frame of the default clock before its loop fade. */
const CLOCK = getFrames({ from: 0, to: 167 });

/** Inputs whose three amounts read differently, so a label names one. */
const SPLITS: ReadonlyArray<[string, Input]> = [
  "default",
  "stone-bund-0-false",
  "vegetated-strip-8-true",
  "a very small retained share",
  "a very small exported share",
  "long raw decimals",
  "minimum",
].map((name) => {
  return [name, INPUTS[name]];
});

const DRAWN = new Map<Input, SedimentFacts[]>();

function _getClip(input: Input): SedimentFacts[] {
  const clip =
    DRAWN.get(input) ??
    CLOCK.map((frame) => {
      return getSedimentFacts({ frame, input });
    });
  DRAWN.set(input, clip);
  return clip;
}

function _assertNothingSplit({
  facts,
  start,
  input,
}: Readonly<{
  facts: SedimentFacts;
  start: SedimentFacts;
  input: Input;
}>): void {
  const { frame, sediment, retained, exported, hasArrow, labels } = facts;
  const { mobilized, balance } = getAmountsFromInput(input);
  assert.equal(sediment.length, 1, `one load at f${frame}`);
  assert.deepEqual(sediment[0], start.sediment[0], `still at f${frame}`);
  assert.deepEqual(
    [retained, exported, hasArrow],
    [undefined, undefined, false],
    `split at f${frame}`,
  );
  assert.ok(labels.includes(mobilized), `source at f${frame}`);
  [input.copy.retained, input.copy.exported, balance].forEach((text) => {
    assert.ok(!labels.includes(text), `"${text}" at f${frame}`);
  });
}

SPLITS.forEach(([name, input]) => {
  test(`the treatment is seated at f55 and nothing is split yet: ${name}`, () => {
    const clip = _getClip(input);
    assert.equal(getSedimentCuesFromClip({ clip, input }).seated, 55);
    clip.slice(0, 56).forEach((facts) => {
      _assertNothingSplit({ facts, start: clip[0], input });
    });
    assert.ok(
      clip[56].sediment[0].right > clip[55].sediment[0].right,
      "the load answers the seated treatment at once",
    );
  });

  test(`each amount waits until the picture has shown it: ${name}`, () => {
    const clip = _getClip(input);
    const cues = getSedimentCuesFromClip({ clip, input });
    const amounts = getAmountsFromInput(input);
    assertCauseBeforeAmount({ cues, input, context: name });
    assert.equal(cues.balance, 112);
    assert.ok((cues.settled ?? 0) <= 84, `deposit settles at ${cues.settled}`);
    assert.ok(clip[150].labels.includes(amounts.retained));
    assert.ok(clip[150].labels.includes(amounts.exported));
  });

  test(`the picture is still from f112 to the loop fade: ${name}`, () => {
    const settled = drawSediment({ frame: 112, input });
    CLOCK.slice(113).forEach((frame) => {
      assert.equal(drawSediment({ frame, input }), settled, `f${frame}`);
    });
    assert.notEqual(drawSediment({ frame: 111, input }), settled);
  });
});

test("the exported sediment is past the whole treatment by f84", () => {
  SPLITS.forEach(([name, input]) => {
    _getClip(input)
      .slice(84)
      .forEach(({ frame, exported, treatment }) => {
        assert.ok(
          !exported || exported.left > treatment.right + 1,
          `${name} f${frame}: rear at ${exported?.left}`,
        );
      });
  });
});

/** Every authored fixture: both kinds, each mass, with and without a tray. */
fixtures.forEach(({ id }) => {
  test(`the steward is in full view on every frame: ${id}`, () => {
    _getClip(INPUTS[id]).forEach((facts) => {
      assertStewardInView({ facts, context: `${id} f${facts.frame}` });
    });
  });
});

test("a zero branch leaves no mark at any frame", () => {
  const allRetained = _getClip(INPUTS["vegetated-strip-8-true"]);
  allRetained.forEach(({ frame, exported, hasArrow, sediment }) => {
    assert.equal(exported, undefined, `f${frame}`);
    assert.equal(hasArrow, false, `f${frame}`);
    sediment.forEach(({ right }) => {
      assert.ok(right <= 510, `f${frame}: sediment at ${right}`);
    });
  });
  assert.ok(allRetained[112].labels.includes("8 = 8 + 0 kg"));
  const allExported = _getClip(INPUTS["stone-bund-0-false"]);
  allExported.forEach(({ frame, retained }) => {
    assert.equal(retained, undefined, `f${frame}`);
  });
  const rest = allExported[150];
  assert.equal(rest.sediment.length, 1);
  assert.ok((rest.exported?.left ?? 0) > EXIT_X);
  assert.ok(rest.labels.includes("8 = 0 + 8 kg"));
});
