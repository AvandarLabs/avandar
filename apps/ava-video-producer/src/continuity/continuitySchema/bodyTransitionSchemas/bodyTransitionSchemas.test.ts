import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import morphStudy from "../../../../storyboards/explainers/study-frame-to-interface.json";
import { PLAIN_DISSOLVE } from "../../__tests__/plainDissolve.fixtures";
import { continuitySchema } from "../continuitySchema";

type Fields = Record<string, unknown>;

/** Parses a study of two diagrams, joined by a dissolve, with beats patched. */
function _parseStudy({
  outgoing = {},
  incoming = {},
}: Readonly<{ outgoing?: Fields; incoming?: Fields }>) {
  const props = structuredClone(PLAIN_DISSOLVE);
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
  const { beats } = continuitySchema.parse(PLAIN_DISSOLVE);
  beats.forEach((beat) => {
    [
      "scope",
      "band",
      "focus",
      "titleFrom",
      "title",
      "ink",
      "blurWindow",
    ].forEach((option) => {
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
    name: "a cut that moves the diagrams alone is rejected",
    patch: {
      outgoing: CLEARED,
      incoming: { transition: { kind: "cut", frames: 0, scope: "body" } },
    },
    message: /no overlap for a still title/,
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
    assert.match(result.error.issues.map(prop("message")).join("; "), message);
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
  const diagram = structuredClone(PLAIN_DISSOLVE.beats[1]);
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
  const diagram = structuredClone(PLAIN_DISSOLVE.beats[1]);
  const [editorial, product] = props.beats;
  const result = continuitySchema.safeParse({
    ...props,
    beats: [editorial, product, { ...diagram, id: "after", transition: WIPE }],
  });
  assert.ok(result.success, result.error?.message);
});

/** One title over both diagrams, so neither beat has to clear or show one. */
const SHARED_TITLE = { title: "Describe a case.", subtitle: "In two ways." };
const HELD = { kind: "dissolve", frames: 24, scope: "body", title: "held" };
const SPATIAL = { kind: "spatial", frames: 24, scope: "body" };

[
  {
    name: "a title held over a dissolve of the diagrams",
    outgoing: SHARED_TITLE,
    incoming: SHARED_TITLE,
    transition: HELD,
  },
  {
    name: "words that leave before the new ones appear",
    outgoing: {},
    incoming: {},
    transition: {
      kind: "dissolve",
      frames: 24,
      ink: { outBy: 0.6, inFrom: 0.625 },
    },
  },
  {
    name: "words that change on one frame",
    outgoing: {},
    incoming: {},
    transition: {
      kind: "spatial",
      frames: 24,
      ink: { outBy: 0.5, inFrom: 0.5 },
    },
  },
  {
    name: "a spatial move of the diagrams that is blurred in its middle",
    outgoing: CLEARED,
    incoming: {},
    transition: { ...SPATIAL, blurWindow: 0.5 },
  },
  {
    name: "a spatial move that is blurred all the way",
    outgoing: {},
    incoming: {},
    transition: { kind: "spatial", frames: 24, blurWindow: 1 },
  },
].forEach(({ name, outgoing, incoming, transition }) => {
  test(`${name} is accepted and keeps its authored options`, () => {
    const result = _parseStudy({
      outgoing,
      incoming: { ...incoming, transition },
    });
    assert.ok(result.success, result.error?.message);
    assert.deepEqual(result.data.beats[1].transition, transition);
  });
});

[
  {
    name: "a held title in a whole-frame transition",
    outgoing: SHARED_TITLE,
    incoming: { ...SHARED_TITLE, transition: { ...HELD, scope: undefined } },
    message: /moves the diagrams alone holds a title/,
  },
  {
    name: "a held title that differs from the one before it",
    outgoing: SHARED_TITLE,
    incoming: { ...SHARED_TITLE, title: "Another title.", transition: HELD },
    message: /same title and subtitle/,
  },
  {
    name: "a held title over another subtitle",
    outgoing: SHARED_TITLE,
    incoming: { ...SHARED_TITLE, subtitle: "In three.", transition: HELD },
    message: /same title and subtitle/,
  },
  {
    name: "a held title that clears first",
    outgoing: { ...SHARED_TITLE, ...CLEARED },
    incoming: { ...SHARED_TITLE, transition: HELD },
    message: /neither clears nor appears/,
  },
  {
    name: "a held title that appears later",
    outgoing: SHARED_TITLE,
    incoming: { ...SHARED_TITLE, transition: { ...HELD, titleFrom: 0.5 } },
    message: /neither clears nor appears/,
  },
  {
    name: "new words that appear before the old ones are gone",
    outgoing: {},
    incoming: {
      transition: {
        kind: "dissolve",
        frames: 24,
        ink: { outBy: 0.6, inFrom: 0.5 },
      },
    },
    message: /before the old ones are gone/,
  },
  {
    name: "words that change across a cut",
    outgoing: {},
    incoming: {
      transition: {
        kind: "cut",
        frames: 0,
        ink: { outBy: 0.5, inFrom: 0.5 },
      },
    },
    message: /need an overlap/,
  },
  {
    name: "a blur window on a dissolve",
    outgoing: {},
    incoming: {
      transition: { kind: "dissolve", frames: 24, blurWindow: 0.5 },
    },
    message: /Only a spatial move has a blur/,
  },
  {
    name: "a blur window that blurs nothing",
    outgoing: {},
    incoming: { transition: { kind: "spatial", frames: 24, blurWindow: 0 } },
    message: />0/,
  },
  {
    name: "a blur window longer than the move",
    outgoing: {},
    incoming: { transition: { kind: "spatial", frames: 24, blurWindow: 1.5 } },
    message: /<=1/,
  },
].forEach(({ name, outgoing, incoming, message }) => {
  test(`${name} is rejected`, () => {
    const result = _parseStudy({ outgoing, incoming });
    assert.equal(result.success, false);
    const messages = result.error.issues.map(prop("message"));
    assert.match(messages.join("; "), message);
  });
});
