import assert from "node:assert/strict";
import test from "node:test";
import { LUMA_JUMP } from "../../../../scripts/lib/FrameGateMeasurements/FrameGateMeasurements.constants";
import {
  BEAT_START,
  drawHandoff,
  type HandoffFrame,
  listFilmFrames,
  makeHandoff,
} from "./focusHandoff.fixtures";
import { valGt } from "@avandar/utils";

const RULE = { x: 502, y: 294.875, width: 822, height: 36 };
const ONE_VALUE = { x: 514, y: 240, width: 50, height: 19 };

/** Makes the second picture arrive on the frame on which the first is gone. */
function _touch(content: {
  diagrams: Array<{ at: number; overlay: object }>;
}): void {
  const [first, second] = content.diagrams;
  Object.assign(first, { source: ONE_VALUE });
  Object.assign(second, { at: 208, source: RULE, focusAt: undefined });
  Object.assign(second.overlay, { at: 208, until: 260 });
}

function _readFrames({
  handoff,
  frames,
}: Parameters<typeof drawHandoff>[0]): Array<{
  frame: number;
  drawn: HandoffFrame;
}> {
  return drawHandoff({ handoff, frames }).map((drawn, index) => {
    return { frame: frames[index], drawn };
  });
}

test("two pictures that touch in time never share a frame, and neither do their marks", () => {
  const handoff = makeHandoff({ change: _touch });
  const turn = BEAT_START + 208;
  const frames = listFilmFrames({ from: turn - 8, to: turn + 12, step: 0.25 });
  _readFrames({ handoff, frames }).forEach(({ frame, drawn }) => {
    const { pictures, spotlights } = drawn;
    assert.equal(pictures.length, 1, `pictures on f${frame}`);
    assert.equal(spotlights.length, 1, `marks on f${frame}`);
    const isAfter = spotlights[0].y > ONE_VALUE.y + ONE_VALUE.height;
    assert.equal(isAfter, frame >= turn, `the mark on f${frame}`);
    // The mark and its picture come and go together.
    assert.equal(pictures[0].opacity, spotlights[0].opacity, `f${frame}`);
  });
});

test("a picture of 36 frames is whole for all but its two fades", () => {
  const handoff = makeHandoff({
    change: ({ diagrams }) => {
      Object.assign(diagrams[0].overlay, {
        at: 172,
        until: 208,
        entryFrames: 12,
        exitFrames: 12,
      });
    },
  });
  const from = BEAT_START + 172;
  const frames = listFilmFrames({ from: from - 1, to: from + 36 });
  const shown = _readFrames({ handoff, frames }).map(({ drawn }) => {
    return drawn.pictures[0]?.opacity ?? 0;
  });
  assert.equal(shown[0], 0);
  assert.equal(shown.at(-1), 0);
  const present = shown.slice(1, -1);
  assert.ok(
    present.every(valGt(0)),
  );
  const whole = present.flatMap((opacity, index) => {
    return opacity === 1 ? [index] : [];
  });
  assert.deepEqual(whole, listFilmFrames({ from: 12, to: 23 }));
});

test("motion blur changes nothing about a picture that does not move", () => {
  const frames = [322.5, 340, 354.25, 448, 480, 518.75];
  const [withBlur, without] = [true, false].map((motionBlur) => {
    const handoff = makeHandoff({
      change: (_content, props) => {
        props.motionBlur = motionBlur;
      },
    });
    return drawHandoff({ handoff, frames }).map(
      ({ pictures, spotlights, annotations }) => {
        return {
          spotlights,
          annotations,
          pictures: pictures.map(({ element, ...place }) => {
            const artwork = element.innerHTML.replace(/still-\w+/g, "still");
            return { ...place, artwork };
          }),
        };
      },
    );
  });
  assert.deepEqual(withBlur, without);
});

test("a picture plays on its own clock, counted from its diagram's start", () => {
  const handoff = makeHandoff({
    change: ({ diagrams }) => {
      Object.assign(diagrams[0], { clock: { holdFrame: 40, releaseAt: 176 } });
      Object.assign(diagrams[0].overlay, { until: 310 });
    },
  });
  const read = (beatFrames: readonly number[]) => {
    const frames = beatFrames.map((frame) => {
      return BEAT_START + frame;
    });
    return drawHandoff({ handoff, frames }).map(({ pictures }) => {
      return pictures[0].element
        .querySelector("svg[viewBox]")!
        .innerHTML.replace(/still-[\w-]+/g, "still");
    });
  };
  const [early, held, playing, late] = read([172, 176, 205, 302]);
  assert.ok(early === held, "it waits for its release");
  assert.ok(held !== playing, "it plays from there");
  assert.ok(playing !== late, "and goes on");
});

test("a picture that is not there leaves nothing in the scene", () => {
  const frames = [BEAT_START + 100, BEAT_START + 171, BEAT_START + 208, 524];
  drawHandoff({ handoff: makeHandoff(), frames }).forEach(({ numCards }) => {
    assert.equal(numCards, 0);
  });
});

test("a signal waits for its picture when the mark comes first", () => {
  const handoff = makeHandoff({
    change: (content) => {
      content.effect = "signal";
      content.signalAt = 280;
    },
  });
  const frames = [BEAT_START + 303, BEAT_START + 310];
  const [before, after] = drawHandoff({ handoff, frames });
  assert.equal(before.spotlights.length, 1);
  assert.equal(before.connectors, 0);
  assert.equal(after.connectors, 1);
});

test("a bracket around the same region at another time is drawn", () => {
  const handoff = makeHandoff({
    change: (content) => {
      content.effect = "bracket";
      content.annotations.push({
        at: 390,
        until: 450,
        kind: "bracket",
        target: RULE,
        seed: 17,
      });
    },
  });
  const [drawn] = drawHandoff({ handoff, frames: [BEAT_START + 420] });
  assert.deepEqual(drawn.annotations, [RULE]);
  assert.equal(drawn.outlines.length, 0);
});

/** The share of a whole white frame that may turn black at once. */
const LARGEST_STEP = LUMA_JUMP / 255;
/** How much of the frame a layer can darken: the scrim, and the card. */
const LAYERS = [
  { layer: "spotlights", share: 1 },
  { layer: "pictures", share: (842 * 250) / (1600 * 1000) },
] as const;

["classic", "avandar", "figtree-studio", "inter-studio"].forEach((themeId) => {
  test(`no fade of the study darkens or lights the film at once in ${themeId}`, () => {
    const handoff = makeHandoff({ themeId });
    [
      { from: 321, to: 333 },
      { from: 349, to: 359 },
      { from: 443, to: 465 },
      { from: 512, to: 525 },
    ].forEach((span) => {
      const frames = listFilmFrames(span);
      const drawn = drawHandoff({ handoff, frames });
      LAYERS.forEach(({ layer, share }) => {
        const strengths = drawn.map((film) => {
          return film[layer][0]?.opacity ?? 0;
        });
        strengths.slice(1).forEach((strength, index) => {
          const step = share * Math.abs(strength - strengths[index]);
          assert.ok(
            step <= LARGEST_STEP,
            `${layer} change by ${step} on f${frames[index + 1]}`,
          );
        });
      });
    });
  });
});
