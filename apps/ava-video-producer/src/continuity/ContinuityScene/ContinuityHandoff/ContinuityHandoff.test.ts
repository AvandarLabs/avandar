/*
 * What the scene draws above two overlapping beats: the incoming title in its
 * own lane, the band over a wipe's seam, and the ring around an aperture.
 */
import "../../../../tests/helpers/registerRemotionTestHooks";
import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import mergeStudy from "../../../../storyboards/explainers/study-graphic-match.json";
import { listFrames } from "../../ContinuityToken/ContinuityToken.fixtures";
import type { VideoThemePatch } from "../../../videoTheme/videoTheme.types";
import type { ContinuityPlan } from "../../continuitySchema/continuitySchema";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const { continuitySchema } =
  await import("../../continuitySchema/continuitySchema");
const { ContinuityScene } = await import("../ContinuityScene");
const { VideoThemeScope } =
  await import("../../../videoTheme/VideoThemeScope/VideoThemeScope");

type Transition = Record<string, unknown>;
type SceneFrame = Readonly<{
  plan: ContinuityPlan;
  frame: number;
  patches?: readonly VideoThemePatch[];
}>;

const BAND = { width: 240 };
const FOCUS = {
  radius: 230,
  from: 0.25,
  until: 0.6,
  ring: { radius: 52, before: 18 },
};

/** Two diagrams of 240 frames, joined by the transition under test. */
function _makePlan({
  transition,
  cameraMotion = true,
}: Readonly<{
  transition: Transition;
  cameraMotion?: boolean;
}>): ContinuityPlan {
  const props = structuredClone(mergeStudy.shots[0].props);
  const [first, second] = props.beats;
  return continuitySchema.parse({
    ...props,
    cameraMotion,
    beats: [
      { ...first, titleClearBefore: 0 },
      { ...second, transition },
    ],
  });
}

function _drawScene({ plan, frame, patches = [] }: SceneFrame): Document {
  Object.assign(globalThis, { __testFrame: frame });
  return new JSDOM(
    renderToStaticMarkup(
      createElement(
        VideoThemeScope,
        { patches },
        createElement(ContinuityScene, { plan, frame }),
      ),
    ),
  ).window.document;
}

/** The opacity and text of every title in a frame, by who draws it. */
function _getTitles(options: SceneFrame): Array<{
  text: string;
  opacity: number;
  inLane: boolean;
  html: string;
}> {
  return Array.from(_drawScene(options).querySelectorAll("header")).map(
    (header) => {
      return {
        text: header.querySelector("h1")!.textContent!,
        opacity: Number(header.style.opacity || 1),
        inLane: header.closest("[data-continuity-beat]") === null,
        html: header.outerHTML,
      };
    },
  );
}

function _getBand(options: SceneFrame): HTMLElement | null {
  return _drawScene(options).querySelector("[data-wipe-band]");
}

/** The ring's outline: one circle, or the first stroke of a sketched one. */
function _getRing(options: SceneFrame): SVGElement | null {
  return _drawScene(options).querySelector("[data-aperture-ring] [stroke]");
}

const WIPE = { kind: "wipe", frames: 24, scope: "body", band: BAND };
const APERTURE = {
  kind: "aperture",
  frames: 24,
  scope: "body",
  origin: { x: 800, y: 480 },
  focus: FOCUS,
};
const OVERLAPS = [
  { name: "24 frames", change: {}, overlap: 24 },
  { name: "36 frames", change: { frames: 36 }, overlap: 36 },
  { name: "half speed", change: { motion: { speed: 0.5 } }, overlap: 48 },
  { name: "double speed", change: { motion: { speed: 2 } }, overlap: 12 },
];

OVERLAPS.flatMap((overlap) => {
  return [
    { ...overlap, kind: "wipe", base: WIPE, cameraMotion: true },
    { ...overlap, kind: "aperture", base: APERTURE, cameraMotion: true },
    { ...overlap, kind: "dissolve", base: APERTURE, cameraMotion: false },
  ];
}).forEach(({ name, change, overlap, kind, base, cameraMotion }) => {
  test(`a ${kind} at ${name} never shows two titles or moves one`, () => {
    const plan = _makePlan({
      transition: { ...base, titleFrom: 0.2, ...change },
      cameraMotion,
    });
    const start = 240 - overlap;
    const incoming = plan.beats[1].title;
    listFrames({ from: start - 12, until: 252 }).forEach((frame) => {
      const visible = _getTitles({ plan, frame }).filter(({ opacity }) => {
        return opacity > 0;
      });
      assert.ok(visible.length <= 1, `f${frame}: ${visible.length} titles`);
      visible.forEach(({ text, inLane }) => {
        assert.equal(text === incoming, frame >= start, `f${frame} ${text}`);
        assert.equal(inLane, frame >= start && frame < 240, `f${frame} lane`);
      });
    });
  });
});

test("a title is drawn the same in its lane and in its beat", () => {
  const laned = _makePlan({ transition: WIPE });
  const beatOwned = _makePlan({ transition: { kind: "dissolve", frames: 24 } });
  listFrames({ from: 217, until: 252 }).forEach((frame) => {
    const [inLane, ...others] = _getTitles({ plan: laned, frame }).slice(-1);
    assert.equal(others.length, 0);
    assert.equal(
      inLane.html,
      _getTitles({ plan: beatOwned, frame }).at(-1)!.html,
      `f${frame}`,
    );
  });
});

OVERLAPS.forEach(({ name, change, overlap }) => {
  test(`a delayed title keeps its place in an overlap of ${name}`, () => {
    const plan = _makePlan({
      transition: { ...WIPE, titleFrom: 0.5, ...change },
    });
    const appearsAt = 240 - overlap / 2;
    const getOpacity = (frame: number) => {
      return _getTitles({ plan, frame }).at(-1)!.opacity;
    };
    assert.equal(getOpacity(appearsAt), 0);
    assert.ok(getOpacity(appearsAt + 1) > 0);
    assert.equal(getOpacity(appearsAt + 24), 1);
  });
});

test("the band crosses above both beats, covers the seam, then is gone", () => {
  const plan = _makePlan({ transition: WIPE });
  const lefts = listFrames({ from: 217, until: 240 }).map((frame) => {
    const document = _drawScene({ plan, frame });
    const band = document.querySelector<HTMLElement>("[data-wipe-band]")!;
    assert.ok(band, `f${frame}`);
    assert.equal(band.style.width, "240px");
    document.querySelectorAll("[data-continuity-beat]").forEach((beat) => {
      assert.ok(
        beat.compareDocumentPosition(band) & band.DOCUMENT_POSITION_FOLLOWING,
        `f${frame}: the band is under ${beat.getAttribute("data-continuity-beat")}`,
      );
    });
    return Number.parseFloat(band.style.left);
  });
  lefts.slice(1).forEach((left, index) => {
    assert.ok(left > lefts[index], `f${218 + index}`);
  });
  [215, 240, 252].forEach((frame) => {
    assert.equal(_getBand({ plan, frame }), null, `f${frame}`);
  });
});

test("the incoming title stands above the band", () => {
  const plan = _makePlan({ transition: WIPE });
  const document = _drawScene({ plan, frame: 230 });
  const [header] = Array.from(document.querySelectorAll("header")).slice(-1);
  assert.ok(
    document
      .querySelector("[data-wipe-band]")!
      .compareDocumentPosition(header) & header.DOCUMENT_POSITION_FOLLOWING,
  );
});

test("the ring is drawn around the origin before the aperture opens", () => {
  const plan = _makePlan({ transition: APERTURE });
  const getShare = (frame: number) => {
    const ring = _getRing({ plan, frame });
    assert.ok(ring, `f${frame}`);
    assert.equal(ring.getAttribute("cx"), "800");
    assert.equal(ring.getAttribute("cy"), "480");
    return 1 - Number(ring.getAttribute("stroke-dashoffset") ?? 0);
  };
  [180, 198].forEach((frame) => {
    assert.equal(_getRing({ plan, frame }), null, `f${frame}`);
  });
  const shares = listFrames({ from: 199, until: 217 }).map(getShare);
  assert.ok(shares[0] > 0);
  shares.slice(1).forEach((share, index) => {
    assert.ok(share >= shares[index], `f${200 + index}`);
  });
  assert.equal(shares.at(-1), 1);
});

test("the ring becomes the rim of the opening, then leaves with it", () => {
  const plan = _makePlan({ transition: APERTURE });
  const radii = listFrames({ from: 216, until: 240 }).map((frame) => {
    return Number(_getRing({ plan, frame })!.getAttribute("r"));
  });
  assert.equal(radii[0], 52);
  radii.slice(1).forEach((radius, index) => {
    assert.ok(radius >= radii[index], `f${217 + index}`);
  });
  const held = radii.filter((radius) => {
    return Math.abs(radius - 230) < 1e-6;
  });
  assert.ok(held.length >= 8, `held for ${held.length} frames`);
  assert.equal(_getRing({ plan, frame: 240 }), null);
});

test("the ring of a body transition stays out of the title lane", () => {
  const getStyle = (transition: Transition) => {
    const plan = _makePlan({ transition });
    const ring = _getRing({ plan, frame: 237 })!;
    return ring.closest("svg")!.getAttribute("style") ?? "";
  };
  // The classic diagrams start 192 pixels down and end 70 pixels up.
  assert.match(getStyle(APERTURE), /clip-path:inset\(192px 0 70px\)/);
  assert.doesNotMatch(getStyle({ ...APERTURE, scope: undefined }), /clip-path/);
});

[
  { name: "camera motion is off", plan: { transition: WIPE } },
  { name: "camera motion is off", plan: { transition: APERTURE } },
].forEach(({ name, plan: { transition } }) => {
  test(`no ${transition.kind} artwork is drawn when ${name}`, () => {
    const plan = _makePlan({ transition, cameraMotion: false });
    [205, 220, 230, 239].forEach((frame) => {
      assert.equal(_getBand({ plan, frame }), null, `f${frame}`);
      assert.equal(_getRing({ plan, frame }), null, `f${frame}`);
    });
  });
});

const HAND_DRAWN: VideoThemePatch[] = [
  {
    other: {
      video: {
        semantic: {
          sketch: {
            shape: { roughness: 2, bowing: 1, seed: 7, randomness: 1 },
          },
        },
      },
    },
  },
];

test("the ring is sketched in a hand-drawn theme", () => {
  const plan = _makePlan({ transition: APERTURE });
  const ring = _getRing({ plan, frame: 220, patches: HAND_DRAWN })!;
  assert.equal(ring.tagName.toLowerCase(), "path");
  assert.ok(ring.closest("[data-rough-shape]"));
  assert.equal(_getRing({ plan, frame: 220 })!.tagName, "circle");
});

test("a sketched ring stays on the rim as the opening grows", () => {
  const plan = _makePlan({ transition: APERTURE });
  /**
   * How far the sketched line strays from the circle it stands for, beyond the
   * two percent by which a sketch's loose ends always miss it.
   */
  const getWobble = (frame: number) => {
    const radius = Number(_getRing({ plan, frame })!.getAttribute("r"));
    const line = _getRing({ plan, frame, patches: HAND_DRAWN })!;
    // Each curve ends on the line, in its last pair of coordinates.
    const ends = line
      .getAttribute("d")!
      .matchAll(/C[^A-Z]*?(\S+)[ ,](\S+)\s*(?=[A-Z]|$)/g);
    const distances = Array.from(ends, ([, x, y]) => {
      return Math.abs(Math.hypot(Number(x) - 800, Number(y) - 480) - radius);
    });
    assert.ok(distances.length > 4, `f${frame}`);
    return Math.max(...distances) - 0.02 * radius;
  };
  const drawn = getWobble(216);
  listFrames({ from: 217, until: 240 }).forEach((frame) => {
    const wobble = getWobble(frame);
    assert.ok(wobble <= drawn + 4, `f${frame}: ${wobble} after ${drawn}`);
  });
});

[
  { name: "slow", tempo: 0.8 },
  { name: "fast", tempo: 1.5 },
].forEach(({ name, tempo }) => {
  test(`the ring is whole before the overlap in a ${name} theme`, () => {
    const patches: VideoThemePatch[] = [
      { other: { video: { semantic: { motion: { tempo } } } } },
    ];
    const plan = _makePlan({ transition: APERTURE });
    const ring = _getRing({ plan, frame: 216, patches });
    assert.equal(Number(ring!.getAttribute("stroke-dashoffset") ?? 0), 0);
    assert.equal(_getRing({ plan, frame: 198, patches }), null);
  });
});
