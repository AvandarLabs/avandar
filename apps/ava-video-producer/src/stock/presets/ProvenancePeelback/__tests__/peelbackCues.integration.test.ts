/** Every word, the link and the accents come in on their own cue. */
import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import {
  createGraphicTextPatch,
  getSourceWithThemePatch,
} from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  ACCENT,
  getInk,
  getTheme,
  INPUT_NAMES,
  INPUTS,
  makeElement,
  readFrame,
  themeNames,
  type InputName,
} from "./peelbackStage";

const LINK = "data-citation-link";
const UNDERLINE = "data-citation-underline";
const PASSAGE_MARK = "data-passage-mark";
type FrameTest = (frame: ReturnType<typeof readFrame>) => boolean;

/** The first quarter frame something is painted on. */
function _getCue({
  isPainted,
  name = "default",
}: Readonly<{ isPainted: FrameTest; name?: InputName }>): number | undefined {
  return getQuarterFrames({ from: 0, to: 150 }).find((frame) => {
    return isPainted(readFrame({ name, frame }));
  });
}

/** The first frame a word of the default input shows on. */
function _getWordCue(word: string): number | undefined {
  return _getCue({
    isPainted: ({ sourceTexts }) => {
      return sourceTexts.some(({ label }) => {
        return label === word;
      });
    },
  });
}

/** Whether a box is accented, not counting the lines of the citation. */
function _makeAccentTest(name: string): FrameTest {
  return ({ ink }) => {
    return getInk({ ink, name }).some(({ color, data }) => {
      return color === ACCENT && !(PASSAGE_MARK in data || UNDERLINE in data);
    });
  };
}

test("Classic brings in the passage, then the link, then the other sheet", () => {
  const [register, notes] = INPUTS.default.sources;
  assert.equal(_getWordCue(register.title), 79);
  assert.equal(_getWordCue(register.locator), 83);
  assert.equal(_getWordCue(register.excerpt), 87);
  [LINK, UNDERLINE].forEach((name, index) => {
    const cue = _getCue({
      isPainted: ({ ink }) => {
        return getInk({ ink, name }).length > 0;
      },
    });
    assert.equal(cue, [91, 95][index]);
  });
  assert.equal(_getWordCue(notes.title), 100);
  assert.equal(_getWordCue(notes.excerpt), 100);
  const { markup } = readFrame({ name: "default", frame: 122 });
  assert.equal(readFrame({ name: "default", frame: 150 }).markup, markup);
});

test("the claim stands in front with its quiet citation mark by f37", () => {
  INPUT_NAMES.forEach((name) => {
    const { claimTexts, sourceTexts, ink } = readFrame({ name, frame: 37 });
    assert.ok(
      claimTexts.some(({ label }) => {
        return label === INPUTS[name].citationLabel;
      }),
    );
    assert.deepEqual(sourceTexts, [], name);
    assert.ok(getInk({ ink, name: "data-citation-mark" }).length > 0);
    assert.equal(
      ink.filter(({ color }) => {
        return color === ACCENT;
      }).length,
      0,
      `${name}: accent before the citation is shown`,
    );
    assert.deepEqual(
      readFrame({ name, frame: 11.75 }).claimTexts.length > 0,
      false,
    );
  });
});

test("the sheet and the citation mark take the accent together", () => {
  const marked = _makeAccentTest("data-citation-mark");
  const opened = _makeAccentTest("data-source-sheet");
  INPUT_NAMES.forEach((name) => {
    assert.equal(_getCue({ isPainted: marked, name }), 100, name);
    assert.equal(_getCue({ isPainted: opened, name }), 100, name);
  });
});

test("locators off takes away the locators and nothing else", () => {
  [79, 85, 99, 150].forEach((frame) => {
    const shown = readFrame({ name: "default", frame });
    const hidden = readFrame({ name: "locators off", frame });
    const locators = INPUTS.default.sources.map(({ locator }) => {
      return locator;
    });
    const getPlaces = (texts: typeof shown.sourceTexts) => {
      return texts.map(({ label, left, top }) => {
        return { label, left, top };
      });
    };
    assert.deepEqual(
      getPlaces(hidden.sourceTexts),
      getPlaces(
        shown.sourceTexts.filter(({ label }) => {
          return !locators.includes(label);
        }),
      ),
    );
    const getBoxes = ({ ink }: typeof shown) => {
      return ink.map(({ data: _data, ...box }) => {
        return box;
      });
    };
    assert.deepEqual(getBoxes(hidden), getBoxes(shown));
  });
});

test("words are measured before the sheets have opened", () => {
  const request = {
    preset: "provenance-peelback",
    schemaVersion: 1,
    input: INPUTS.default,
  } as const;
  const measure = (frame: number) => {
    return getRenderedTextFitReport({
      request,
      outerSource: getSourceWithThemePatch(
        "figtree-studio",
        createGraphicTextPatch({ data: { size: "14px" } }),
      ),
      frames: [frame],
    });
  };
  assert.deepEqual(
    Object.keys(measure(20).layouts).sort(),
    Object.keys(measure(150).layouts).sort(),
  );
});

test("everything is settled before the loop fade under every theme", () => {
  themeNames.forEach((themeName) => {
    const { graphic } = getTheme(themeName).semantic.motion.loopFade;
    (["default", "changed"] as const).forEach((name) => {
      const rest = 180 - graphic - 12;
      const { markup } = readFrame({ name, frame: rest, themeName });
      [rest + 0.25, 150, 180 - graphic, 179].forEach((frame) => {
        assert.equal(readFrame({ name, frame, themeName }).markup, markup);
      });
    });
  });
});

test("seeking in one mounted tree draws what a fresh tree draws", async (context) => {
  const tree = mountInDom(context);
  const frames = [0, 23, 60, 86, 99, 150, 110, 92, 64, 39, 12, 165, 30];
  await frames.reduce(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: INPUTS.default });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
