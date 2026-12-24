/**
 * When things come in and go: the setting, the answers to the dock, and the
 * totals. Each rule is checked under every theme.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { INPUTS, makeInputWithSites } from "./clinicInputs";
import {
  draw,
  findDock,
  getFrames,
  getInkByData,
  getMotion,
  getStrongest,
  getTheme,
  readFrame,
  readInk,
  SEEN,
  themeNames,
} from "./clinicStage";

themeNames.forEach((themeName) => {
  test(`the setting is there on f12 and whole before the clinic folds: ${themeName}`, () => {
    const input = INPUTS.default;
    const early = readFrame({ frame: 11, themeName, input });
    assert.equal(early.ink.length + early.texts.length, 0, "f11 paints");
    const { loopEnvelope } = getMotion(themeName);
    getFrames({ from: 12, to: 30 }).forEach((frame) => {
      const ink = readInk({ frame, themeName, input });
      // The clip fades in from the ground over everything it shows.
      const envelope = loopEnvelope(frame, 180);
      ["data-clinic", "data-site-id"].forEach((name) => {
        const strongest = getStrongest(getInkByData({ ink, name }));
        const seen = strongest * envelope;
        assert.ok(seen >= SEEN, `${name} at ${seen} on f${frame}`);
      });
      [...input.slots, ...input.people].forEach(({ id }) => {
        const rows = ink.filter(({ data }) => {
          return data["data-slot-id"] === id || data["data-person-id"] === id;
        });
        const seen = getStrongest(rows) * envelope;
        const isHere = rows.length > 0;
        assert.ok(!isHere || seen >= SEEN, `${id} at ${seen} on f${frame}`);
      });
    });
    const [whole, still] = [38, 41].map((frame) => {
      return draw({ frame, themeName, input });
    });
    assert.equal(whole, still, "something still moves after f38");
  });
});

/** Roads from right to left, straight up and straight down. */
const OTHER_WAYS = [
  [
    { x: 0.85, y: 0.15 },
    { x: 0.15, y: 0.85 },
  ],
  [
    { x: 0.5, y: 0.7 },
    { x: 0.5, y: 0.29 },
  ],
  [
    { x: 0.5, y: 0.29 },
    { x: 0.5, y: 0.7 },
  ],
] as const;

[
  ...themeNames.map((themeName) => {
    return { themeName, way: "as supplied", input: INPUTS.default };
  }),
  ...["classic", "slow-tempo", "fast-tempo", "tempo-0"].flatMap((themeName) => {
    return OTHER_WAYS.map((route) => {
      const input = {
        ...INPUTS.default,
        sites: makeInputWithSites(route).sites,
      };
      return { themeName, way: JSON.stringify(route), input };
    });
  }),
].forEach(({ themeName, way, input }) => {
  test(`tags and the header line answer the dock: ${themeName} ${way}`, () => {
    const names = ["data-booking", "data-slot-tag", "data-roster-rule"];
    const docked = findDock({ themeName, input });
    getFrames({ from: docked - 3, to: docked }).forEach((frame) => {
      const ink = readInk({ frame, themeName, input });
      names.forEach((name) => {
        const found = getInkByData({ ink, name });
        assert.equal(found.length, 0, `${name} is on f${frame}`);
      });
    });
    const [cue, whole, held] = [docked + 1, 102, 150].map((frame) => {
      return readInk({ frame, themeName, input });
    });
    names.forEach((name) => {
      const strongest = getStrongest(getInkByData({ ink: cue, name }));
      assert.ok(strongest >= SEEN, `${name} at ${strongest} on its cue`);
      assert.deepEqual(
        getInkByData({ ink: whole, name }),
        getInkByData({ ink: held, name }),
        `${name} is not at full strength on f102`,
      );
    });
  });
});

["ghost-0.6", "ghost-0", "classic"].forEach((themeName) => {
  test(`what comes in starts as a trace of the theme: ${themeName}`, () => {
    const input = INPUTS.default;
    const { ghost } = getTheme(themeName).semantic.alpha;
    const dock = findDock({ themeName, input });
    const cues = [
      { name: "data-booking", frame: dock + 1 },
      { name: "data-slot-tag", frame: dock + 1 },
      { name: "data-ring", frame: 103 },
      { name: "data-ledger", frame: 133 },
    ];
    cues.forEach(({ name, frame }) => {
      const ink = readInk({ frame, themeName, input });
      const strongest = getStrongest(getInkByData({ ink, name }));
      const least = Math.max(SEEN, ghost);
      assert.ok(strongest >= least, `${name} at ${strongest} on f${frame}`);
    });
  });
});

themeNames.forEach((themeName) => {
  test(`totals come on f133 and then nothing moves: ${themeName}`, () => {
    const input = INPUTS.default;
    const { people, booked, unbooked, slots, open } = input.copy;
    const labels = [people, booked, unbooked, slots, open];
    const [early, cue] = [132, 133].map((frame) => {
      return readFrame({ frame, themeName, input }).texts;
    });
    labels.forEach((label) => {
      const isTotal = ({ label: words }: { label: string }): boolean => {
        return words === label;
      };
      assert.ok(!early.some(isTotal), `${label} is on f132`);
      const { opacity = 0 } = cue.find(isTotal)?.lines[0] ?? {};
      assert.ok(opacity >= SEEN, `${label} at ${opacity} on f133`);
    });
    // The longest loop fade a theme can name starts on f150.
    const settled = draw({ frame: 138, themeName, input });
    [150, 167, 179].forEach((frame) => {
      const later = draw({ frame, themeName, input });
      assert.equal(later, settled, `f${frame} differs from f138`);
    });
  });
});

themeNames.forEach((themeName) => {
  test(`the globe has left before the clinic does: ${themeName}`, () => {
    const input = INPUTS["globe-default"];
    const read = (frame: number): number => {
      const ink = readInk({ frame, themeName, input });
      return getStrongest(getInkByData({ ink, name: "data-globe" }));
    };
    assert.ok(read(12) >= SEEN, "no globe on f12");
    assert.equal(read(35), 1, "the globe is not whole on f35");
    [49, 50, 60, 84, 150].forEach((frame) => {
      assert.equal(read(frame), 0, `the globe is still there on f${frame}`);
    });
  });
});
