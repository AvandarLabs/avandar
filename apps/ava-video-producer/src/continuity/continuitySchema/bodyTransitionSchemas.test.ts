import assert from "node:assert/strict";
import test from "node:test";
import morphStudy from "../../../storyboards/explainers/study-frame-to-interface.json";
import mergeStudy from "../../../storyboards/explainers/study-graphic-match.json";
import { continuitySchema } from "./continuitySchema";

type Fields = Record<string, unknown>;
/** Fields to change on a study's two beats. */
type StudyPatch = Readonly<{ outgoing?: Fields; incoming?: Fields }>;

/** Parses a study of two diagrams, joined by a dissolve, with beats patched. */
function _parseStudy({ outgoing = {}, incoming = {} }: StudyPatch) {
  const props = structuredClone(mergeStudy.shots[0].props);
  const [first, second] = props.beats;
  return continuitySchema.safeParse({
    ...props,
    beats: [
      { ...first, ...outgoing },
      { ...second, ...incoming },
    ],
  });
}

const WIPE = {
  kind: "wipe",
  frames: 24,
  scope: "body",
  titleFrom: 0.5,
  band: { width: 240 },
};
const APERTURE = {
  kind: "aperture",
  frames: 24,
  scope: "body",
  focus: {
    on: { x: 480, y: 288 },
    radius: 230,
    from: 0.25,
    until: 0.6,
    ring: { radius: 52, before: 18 },
  },
};
const CLEARED = { titleClearBefore: 0 };

test("a plan without body transitions leaves every option of theirs unset", () => {
  const { beats } = continuitySchema.parse(mergeStudy.shots[0].props);
  beats.forEach((beat) => {
    ["scope", "band", "focus", "titleFrom"].forEach((option) => {
      assert.equal(option in beat.transition, false, `${beat.id} ${option}`);
    });
  });
});

[
  { name: "a wipe behind a band", transition: WIPE },
  { name: "an aperture around one object", transition: APERTURE },
].forEach(({ name, transition }) => {
  test(`${name} keeps its authored options`, () => {
    const result = _parseStudy({
      outgoing: CLEARED,
      incoming: { transition },
    });
    assert.ok(result.success, result.error?.message);
    assert.deepEqual(result.data.beats[1].transition, transition);
  });
});

[
  {
    name: "a body transition over a title that never clears is rejected",
    patch: { incoming: { transition: WIPE } },
    message: /clear its title/,
  },
  {
    name: "a band on an aperture is rejected",
    patch: {
      outgoing: CLEARED,
      incoming: { transition: { ...APERTURE, band: { width: 240 } } },
    },
    message: /Only a wipe/,
  },
  {
    name: "a focus on a wipe is rejected",
    patch: {
      outgoing: CLEARED,
      incoming: { transition: { ...WIPE, focus: APERTURE.focus } },
    },
    message: /Only an aperture/,
  },
  {
    name: "a pause that ends before it starts is rejected",
    patch: {
      outgoing: CLEARED,
      incoming: {
        transition: {
          ...APERTURE,
          focus: { ...APERTURE.focus, from: 0.6, until: 0.6 },
        },
      },
    },
    message: /pause must end after it starts/,
  },
  {
    name: "a ring wider than the pause it opens into is rejected",
    patch: {
      outgoing: CLEARED,
      incoming: {
        transition: {
          ...APERTURE,
          focus: { ...APERTURE.focus, ring: { radius: 231, before: 18 } },
        },
      },
    },
    message: /ring must fit inside/,
  },
  {
    name: "a pause wide enough to uncover the whole stage is rejected",
    patch: {
      outgoing: CLEARED,
      incoming: {
        transition: { ...APERTURE, focus: { ...APERTURE.focus, radius: 840 } },
      },
    },
    message: /<=300/,
  },
  {
    name: "a pause wider than half a diagram's height is rejected",
    patch: {
      outgoing: CLEARED,
      incoming: {
        transition: { ...APERTURE, focus: { ...APERTURE.focus, radius: 301 } },
      },
    },
    message: /<=300/,
  },
  {
    name: "a ring that starts before its outgoing beat is rejected",
    patch: {
      outgoing: CLEARED,
      incoming: {
        transition: {
          ...APERTURE,
          focus: { ...APERTURE.focus, ring: { radius: 52, before: 217 } },
        },
      },
    },
    message: /ring must be drawn within the previous beat/,
  },
  {
    name: "an aperture with both a subject and a stage origin is rejected",
    patch: {
      outgoing: CLEARED,
      incoming: { transition: { ...APERTURE, origin: { x: 800, y: 480 } } },
    },
    message: /subject or on a stage origin, not both/,
  },
  {
    name: "an aperture without a subject or an origin is rejected",
    patch: {
      outgoing: CLEARED,
      incoming: { transition: { ...APERTURE, focus: undefined } },
    },
    message: /authored stage origin/,
  },
  {
    name: "a title that clears as it starts to appear is rejected",
    patch: {
      outgoing: CLEARED,
      incoming: { transition: WIPE, titleClearBefore: 228 },
    },
    message: /reading hold/,
  },
  {
    name: "a title that appears after the overlap is rejected",
    patch: {
      outgoing: CLEARED,
      incoming: { transition: { ...WIPE, titleFrom: 1 } },
    },
    message: /<1/,
  },
].forEach(({ name, patch, message }) => {
  test(name, () => {
    const result = _parseStudy(patch);
    assert.equal(result.success, false);
    assert.match(
      result.error.issues
        .map((issue) => {
          return issue.message;
        })
        .join("; "),
      message,
    );
  });
});

test("a pause may be as wide as half a diagram's height", () => {
  const focus = { ...APERTURE.focus, radius: 300 };
  const result = _parseStudy({
    outgoing: CLEARED,
    incoming: { transition: { ...APERTURE, focus } },
  });
  assert.ok(result.success, result.error?.message);
});

test("a product beat has no title to delay", () => {
  const props = structuredClone(morphStudy.shots[0].props);
  const [editorial, product] = props.beats;
  const result = continuitySchema.safeParse({
    ...props,
    beats: [
      editorial,
      { ...product, transition: { ...product.transition, titleFrom: 0.5 } },
    ],
  });
  assert.equal(result.success, false);
  assert.match(result.error.issues[0].message, /draw no title/);
});

test("an aperture cannot open on a subject of a product beat", () => {
  const props = structuredClone(morphStudy.shots[0].props);
  const diagram = structuredClone(mergeStudy.shots[0].props.beats[1]);
  const [editorial, product] = props.beats;
  const result = continuitySchema.safeParse({
    ...props,
    beats: [
      editorial,
      product,
      { ...diagram, id: "after", transition: APERTURE },
    ],
  });
  assert.equal(result.success, false);
  assert.match(result.error.issues[0].message, /subject of a diagram/);
});

test("a body transition out of a product beat needs no cleared title", () => {
  const props = structuredClone(morphStudy.shots[0].props);
  const diagram = structuredClone(mergeStudy.shots[0].props.beats[1]);
  const [editorial, product] = props.beats;
  const result = continuitySchema.safeParse({
    ...props,
    beats: [editorial, product, { ...diagram, id: "after", transition: WIPE }],
  });
  assert.ok(result.success, result.error?.message);
});
