/** Where everything stands: rows, stops, facts and words, as painted. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  getDistance,
  getUnion,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  assertFactsKeepTheirRow,
  assertHeadingsStandOverStops,
  assertOutlinesStandFree,
  assertRowsHoldTheirParts,
  assertWordsStandFree,
  getBand,
  type Scene,
} from "./custodyClearance";
import {
  getFrames,
  INPUTS,
  isDrawable,
  readFrame,
  themeNames,
  withoutGlobe,
  type CustodyFrame,
  type InputName,
} from "./custodyStage";
import type { Input } from "../ColdChainCustody.schema";

/** Setting, both legs, both stops, the emphasis and the hold. */
const SCENES = [35, 50, 64, 72, 95, 107, 115, 127, 150];

const ALL_CASES = themeNames.flatMap((themeName) => {
  return (["default", "changed", "one", "five-words"] as const).map(
    (inputName) => {
      return { themeName, inputName };
    },
  );
});

test("the facts of every row keep to it, on every frame", () => {
  (["default", "changed", "dense", "five", "five-at-signs"] as const).forEach(
    (inputName) => {
      const input = withoutGlobe(INPUTS[inputName]);
      getFrames({ from: 12, to: 167, step: 5 })
        .concat(getFrames({ from: 60, to: 70 }))
        .concat(getFrames({ from: 104, to: 116 }))
        .forEach((frame) => {
          assertFactsKeepTheirRow({
            frame,
            drawn: readFrame({ frame, input }),
            input,
            name: `${inputName} f${frame}`,
          });
        });
    },
  );
});

/** The scenes of the theme that is being checked, each drawn once. */
const DRAWN = new Map<string, CustodyFrame>();

function _readScene(
  options: Readonly<{ frame: number; input: Input; themeName: string }>,
): CustodyFrame {
  const { frame, input, themeName } = options;
  const [first] = DRAWN.keys();
  if (first && !first.startsWith(`${themeName} `)) {
    DRAWN.clear();
  }
  const key = `${themeName} ${frame} ${JSON.stringify(input)}`;
  const drawn = DRAWN.get(key) ?? readFrame(options);
  DRAWN.set(key, drawn);
  return drawn;
}

/** Draws every scene of some cases and checks it. */
function _forEachScene({
  cases,
  check,
}: Readonly<{
  cases: ReadonlyArray<{ themeName: string; inputName: InputName }>;
  check: (scene: Scene) => void;
}>): void {
  cases.filter(isDrawable).forEach(({ themeName, inputName }) => {
    const input = withoutGlobe(INPUTS[inputName]);
    SCENES.forEach((frame) => {
      check({
        frame,
        drawn: _readScene({ frame, input, themeName }),
        input,
        name: `${themeName} ${inputName} f${frame}`,
      });
    });
  });
}

function _assertIdsStayInPlace({
  themeName,
  inputName,
}: Readonly<{ themeName: string; inputName: InputName }>): void {
  const input = withoutGlobe(INPUTS[inputName]);
  getFrames({ from: 32, to: 150, step: 6 }).forEach((frame) => {
    const drawn = readFrame({ frame, input, themeName });
    input.crates.forEach(({ id }, row) => {
      const { x, y } = drawn.containers[row];
      const lines = drawn.texts.filter(({ label }) => {
        return label === id;
      });
      assert.equal(lines.length, 1, `${inputName} f${frame}: ${id}`);
      const [text] = lines;
      const name = `${inputName} f${frame}: ${JSON.stringify(text)}`;
      assert.ok(text.left >= x + 12 && text.left <= x + 24, name);
      assert.ok(text.left >= 265 && text.right <= 948, name);
      assert.ok(text.top >= 150 && text.bottom <= 405, name);
      assert.ok(text.bottom - text.top <= 17, `${name} takes two lines`);
      assert.ok(text.top < y && text.bottom > y, name);
    });
  });
}

themeNames.forEach((themeName) => {
  const cases = ALL_CASES.filter((testCase) => {
    return testCase.themeName === themeName;
  });

  test(`facts keep to their row: ${themeName}`, () => {
    _forEachScene({ cases, check: assertFactsKeepTheirRow });
  });

  test(`stop headings stand over their columns: ${themeName}`, () => {
    _forEachScene({ cases, check: assertHeadingsStandOverStops });
  });

  test(`no word meets a line, a mark or another word: ${themeName}`, () => {
    _forEachScene({ cases, check: assertWordsStandFree });
  });

  test(`rows stay apart and hold what is theirs: ${themeName}`, () => {
    _forEachScene({ cases, check: assertRowsHoldTheirParts });
  });

  test(`outlines around open facts touch nothing: ${themeName}`, () => {
    _forEachScene({ cases, check: assertOutlinesStandFree });
  });

  test(`names of any shape stay off the border of their band: ${themeName}`, () => {
    const input = withoutGlobe(INPUTS["five-names"]);
    const frame = 127;
    assertRowsHoldTheirParts({
      frame,
      drawn: readFrame({ frame, input, themeName }),
      input,
      name: themeName,
    });
  });
});

["classic", "tracking-0.4", "tracking-0.6", "tracked-studio"].forEach(
  (themeName) => {
    test(`an ID keeps its place beside its container on the whole way: ${themeName}`, () => {
      (["five", "five-at-signs", "five-words", "default"] as const).forEach(
        (inputName) => {
          _assertIdsStayInPlace({ themeName, inputName });
        },
      );
    });
  },
);

test("the globe stays whole and clear of the headings under any line", () => {
  ["classic", "heavy-lines", "wildest-lines", "thickest-lines"].forEach(
    (themeName) => {
      const drawn = readFrame({ frame: 150, input: INPUTS.five, themeName });
      const [globe, others] = [true, false].map((isGlobe) => {
        return drawn.ink.filter(({ data }) => {
          return "data-globe" in data === isGlobe;
        });
      });
      const { left, right } = getUnion(globe)!;
      // A radius of 30, and an outline that leaves the land in sight.
      assert.ok(right - left <= 67, `${themeName}: ${right - left} wide`);
      [...others, ...drawn.texts].forEach((piece) => {
        const gap = getDistance(getUnion(globe)!, piece);
        assert.ok(gap >= 4, `${themeName}: ${gap}`);
      });
    },
  );
});

test("fewer containers have higher rows, up to a limit", () => {
  const { crates } = INPUTS.five;
  const heights = [5, 4, 3, 2, 1].map((numCrates) => {
    const input = withoutGlobe({
      ...INPUTS.five,
      crates: crates.slice(0, numCrates),
    });
    const { top, bottom } = getBand({
      drawn: readFrame({ frame: 35, input }),
      crateId: crates[0].id,
    });
    return Math.round(bottom - top);
  });
  assert.deepEqual(heights, [48, 61, 70, 70, 70]);
});

test("a short ID keeps its full type size", () => {
  const { texts } = readFrame({ frame: 150, input: INPUTS.default });
  const [id, name] = ["a", "Container A"].map((label) => {
    return texts.find((text) => {
      return text.label === label;
    })!;
  });
  assert.equal(id.bottom - id.top, name.bottom - name.top);
});

/** The letter spacings of all words in a frame, without counts. */
function _getLetterSpacings(markup: string): string[] {
  return [...markup.matchAll(/<text aria-label=[^>]*>/g)].map(([tag]) => {
    return /letter-spacing="([^"]*)"/.exec(tag)?.[1] ?? "none";
  });
}

test("words keep the letter spacing of the theme wherever it fits", () => {
  [
    { themeName: "tracking--0.1", spacing: "-1.2" },
    { themeName: "tracking-0.1", spacing: "1.2" },
    { themeName: "tracking-0.4", spacing: "4.8" },
  ].forEach(({ themeName, spacing }) => {
    const { markup } = readFrame({
      frame: 150,
      input: INPUTS.default,
      themeName,
    });
    const spacings = _getLetterSpacings(markup);
    assert.ok(spacings.length > 15, `${spacings.length} texts`);
    assert.deepEqual([...new Set(spacings)], [spacing], themeName);
  });
});

test("words that have no room for a wide letter spacing keep some of it", () => {
  const { markup } = readFrame({
    frame: 150,
    input: INPUTS["five-words"],
    themeName: "tracking-0.4",
  });
  _getLetterSpacings(markup).forEach((spacing) => {
    assert.ok(Number(spacing) >= 1.2 && Number(spacing) <= 4.8, spacing);
  });
});
