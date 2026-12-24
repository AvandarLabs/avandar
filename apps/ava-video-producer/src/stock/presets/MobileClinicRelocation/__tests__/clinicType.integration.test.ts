/** How words are set: the theme's type steps and line heights. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { assertPaintStandsFree } from "./clinicClearance";
import { INPUTS, isDrawable, type InputName } from "./clinicInputs";
import {
  BUILT_IN_THEMES,
  LINE_HEIGHT_THEME_NAMES,
  readFrame,
  type ClinicFrame,
} from "./clinicStage";
import type { Input } from "../MobileClinicRelocation.schema";

const SET_INPUTS: InputName[] = [
  "default",
  "at-signs",
  "short-then-long",
  "tall-words",
];

LINE_HEIGHT_THEME_NAMES.forEach((themeName) => {
  test(`a role may have any line height in a measured font: ${themeName}`, () => {
    SET_INPUTS.filter((inputName) => {
      return isDrawable({ themeName, inputName });
    }).forEach((inputName) => {
      const input: Input = INPUTS[inputName];
      [30, 108, 150].forEach((frame) => {
        const drawn = readFrame({ frame, input, themeName });
        const name = `${themeName} ${inputName} f${frame}`;
        assertPaintStandsFree({ drawn, input, name });
      });
    });
  });
});

type WordGroup = Readonly<{ name: string; labels: string[] }>;

/** The words that share one size, by the step of the type scale it follows. */
function _getWordGroups({ sceneLabel, sites, slots, people, copy }: Input): {
  xs: WordGroup[];
  "3xs": WordGroup[];
} {
  const { map, clinic, ...totals } = copy;
  return {
    xs: [
      { name: "captions", labels: [sceneLabel, map] },
      { name: "header", labels: [clinic] },
      { name: "slots", labels: slots.map(prop("label")) },
    ],
    "3xs": [
      { name: "sites", labels: sites.map(prop("label")) },
      { name: "people", labels: people.map(prop("label")) },
      { name: "totals", labels: Object.values(totals) },
    ],
  };
}

/** The one size a group of words is painted in. Fails if there are several. */
function _getGroupSize({
  drawn,
  group: { name, labels },
}: Readonly<{ drawn: ClinicFrame; group: WordGroup }>): number {
  const sizes = drawn.texts
    .filter(({ label }) => {
      return labels.includes(label);
    })
    .map(prop("fontSize"));
  assert.ok(sizes.length >= labels.length, `${name} are not all there`);
  const [size, ...others] = [...new Set(sizes)];
  assert.deepEqual(others, [], `${name} have sizes of their own`);
  return size;
}

function _readSizes({
  themeName,
  inputName,
}: Readonly<{ themeName: string; inputName: InputName }>): {
  xs: number[];
  "3xs": number[];
} {
  const input: Input = INPUTS[inputName];
  const drawn = readFrame({ frame: 150, input, themeName });
  assertPaintStandsFree({ drawn, input, name: `${themeName} ${inputName}` });
  const groups = _getWordGroups(input);
  const read = (group: WordGroup): number => {
    return _getGroupSize({ drawn, group });
  };
  return { xs: groups.xs.map(read), "3xs": groups["3xs"].map(read) };
}

[
  ...BUILT_IN_THEMES.map((themeName) => {
    return { themeName, xs: 14, "3xs": 12 };
  }),
  { themeName: "larger-steps", xs: 16, "3xs": 14 },
  { themeName: "smaller-steps", xs: 12, "3xs": 12 },
].forEach(({ themeName, ...expected }) => {
  test(`words have the size of their type step: ${themeName}`, () => {
    const sizes = _readSizes({ themeName, inputName: "default" });
    const steps = ["xs", "3xs"] as const;
    steps.forEach((step) => {
      sizes[step].forEach((size, index) => {
        assert.equal(size, expected[step], `${step} group ${index}`);
      });
    });
  });
});

["largest-steps", "font-step-3xs-at-36", "font-step-xs-at-96"].forEach(
  (themeName) => {
    test(`words grow as far as there is room for all: ${themeName}`, () => {
      const [short, ...longer] = SET_INPUTS.map((inputName) => {
        return _readSizes({ themeName, inputName });
      });
      const step = themeName.includes("3xs") ? "3xs" : "xs";
      const usual = step === "xs" ? 14 : 12;
      short[step].forEach((size) => {
        assert.ok(size > usual, `${size} where ${usual} is usual`);
      });
      longer.forEach((sizes) => {
        sizes[step].forEach((size, index) => {
          assert.ok(size >= usual && size <= short[step][index]);
        });
      });
    });
  },
);

/** Words that fill their column at the usual size, and no larger one. */
const LONG_WORDS: Input = {
  ...INPUTS.default,
  slots: INPUTS.default.slots.map((slot, index) => {
    return { ...slot, label: `WWWWWWWWW${index}` };
  }),
  people: INPUTS.default.people.map((person, index) => {
    return { ...person, label: `WWWWWWWWWWW${index}` };
  }),
};

["larger-steps", "largest-steps", "font-step-3xs-at-96"].forEach(
  (themeName) => {
    test(`no word is broken to make it larger: ${themeName}`, () => {
      [INPUTS.default, LONG_WORDS].forEach((input) => {
        const { texts } = readFrame({ frame: 150, input, themeName });
        texts.forEach(({ label, lines }) => {
          const painted = lines.map(prop("text")).join(" ");
          assert.equal(painted, label);
        });
      });
    });
  },
);
