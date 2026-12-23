/** Where everything stands: rows, stops, facts and words, as painted. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import {
  getDistance,
  getUnion,
  isInside,
  isOverlapping,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getFrames,
  INPUTS,
  isDrawable,
  isEmphasis,
  readFrame,
  themeNames,
  withoutGlobe,
  type CustodyFrame,
  type CustodyText,
  type InputName,
} from "./custodyStage";
import type { Input } from "../ColdChainCustody.schema";

const PORTS = [280, 510, 740];
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };
/** The least free space around the facts of a row. */
const CLEARANCE = 4;

/** Setting, both legs, both stops, the emphasis and the hold. */
const SCENES = [35, 50, 64, 72, 95, 107, 115, 127, 150];

const ALL_CASES = themeNames.flatMap((themeName) => {
  return (["default", "changed", "one", "five"] as const).map((inputName) => {
    return { themeName, inputName };
  });
});

function _getBand({
  drawn,
  crateId,
}: Readonly<{ drawn: CustodyFrame; crateId: string }>): Box {
  const band = getUnion(
    drawn.ink.filter(({ data }) => {
      return data["data-row-band"] === crateId;
    }),
  );
  assert.ok(band, `Container ${crateId} has no band`);
  return band;
}

/** Whether ink or a text belongs to one container's row. */
function _isOwnRow({
  data,
  crateId,
}: Readonly<{ data: Ink["data"]; crateId: string }>): boolean {
  return data["data-container"] === crateId;
}

function _getRowTexts({
  drawn,
  crate,
  row,
}: Readonly<{
  drawn: CustodyFrame;
  crate: Input["crates"][number];
  row: number;
}>): CustodyText[] {
  const { y } = drawn.containers[row];
  return drawn.texts.filter(({ label, top, bottom }) => {
    const isOwn = label === crate.id || label === crate.label;
    return isOwn && top < y + 36 && bottom > y - 16;
  });
}

/** One stop's facts of one container, and where they belong. */
type FactsPlace = Readonly<{
  drawn: CustodyFrame;
  input: Input;
  facts: Box;
  crateId: string;
  row: number;
  /** Names the facts in a failure. */
  place: string;
}>;

/** Nearest to their own container, under their stop and on their band. */
function _assertFactsBelong({
  drawn,
  input,
  facts,
  crateId,
  row,
  place,
  stopId,
}: FactsPlace & { stopId: string }): void {
  const lanes = drawn.containers.map(prop("y"));
  const center = (facts.top + facts.bottom) / 2;
  const nearest = lanes.reduce((best, y, lane) => {
    return Math.abs(center - y) < Math.abs(center - lanes[best]) ? lane : best;
  }, 0);
  assert.equal(nearest, row, `${place} are nearest to ${nearest}`);
  if (input.showMonitoring) {
    const port = PORTS[input.stops.map(prop("id")).indexOf(stopId)];
    const middle = (facts.left + facts.right) / 2;
    assert.ok(Math.abs(middle - port) <= 1, `${place} stand at ${middle}`);
  }
  const band = _getBand({ drawn, crateId });
  assert.ok(isInside(facts, band), `${place} leave their band`);
}

function _assertFactsStandFree({
  drawn,
  input,
  facts,
  crateId,
  row,
  place,
}: FactsPlace): void {
  drawn.ink.forEach((piece) => {
    if (!_isOwnRow({ data: piece.data, crateId })) {
      const gap = getDistance(facts, piece);
      assert.ok(
        gap >= CLEARANCE - 1e-6,
        `${place}: ${gap} to ${JSON.stringify(piece.data)}`,
      );
    }
  });
  const ownTexts = _getRowTexts({ drawn, crate: input.crates[row], row });
  drawn.texts.forEach((text) => {
    const gap = getDistance(facts, text);
    const least = ownTexts.includes(text) ? 1 : CLEARANCE;
    assert.ok(gap >= least, `${place}: ${gap} to ${text.label}`);
  });
}

type Scene = Readonly<{ drawn: CustodyFrame; input: Input; name: string }>;

function _assertFactsKeepTheirRow({ drawn, input, name }: Scene): void {
  drawn.facts.forEach(({ crateId, stopId, ink }) => {
    const row = input.crates.map(prop("id")).indexOf(crateId);
    const options = {
      ...{ drawn, input, crateId, row },
      facts: getUnion(ink)!,
      place: `${name}: facts of ${row} at ${stopId}`,
    };
    _assertFactsBelong({ ...options, stopId });
    _assertFactsStandFree(options);
  });
}

function _assertHeadingsStandOverStops({ drawn, input, name }: Scene): void {
  input.stops.forEach(({ id, label }, stop) => {
    const port = PORTS[stop];
    const named = drawn.texts.find(({ label: words, bottom, left, right }) => {
      return words === label && bottom < 150 && left < port && right > port;
    });
    assert.ok(named, `${name}: no heading over stop ${stop}`);
    const middle = (named.left + named.right) / 2;
    assert.ok(Math.abs(middle - port) <= 1, `${name}: ${middle}`);
    const glyph = getUnion(
      drawn.ink.filter(({ data }) => {
        return data["data-stop-glyph"] === id;
      }),
    );
    assert.ok(glyph, `${name}: no glyph at ${stop}`);
    const center = (glyph.left + glyph.right) / 2;
    assert.ok(Math.abs(center - port) <= 1, `${name}: ${center}`);
    assert.ok(!isOverlapping(glyph, named), `${name}: glyph on its name`);
    assert.ok(named.top - glyph.bottom <= 12, `${name}: glyph far away`);
  });
}

function _assertWordsStandFree({ drawn, name }: Scene): void {
  drawn.texts.forEach((text, index) => {
    assert.ok(isInside(text, STAGE), `${name}: ${text.label} off stage`);
    drawn.texts.slice(index + 1).forEach((other) => {
      assert.ok(
        !isOverlapping(text, other),
        `${name}: ${text.label} on ${other.label}`,
      );
    });
    drawn.ink.forEach((piece) => {
      const isGround = "data-row-band" in piece.data;
      assert.ok(
        isGround || !isOverlapping(text, piece),
        `${name}: ${text.label} on ${JSON.stringify(piece.data)}`,
      );
    });
  });
  drawn.ink.forEach((piece) => {
    const where = `${name}: ${JSON.stringify(piece)} off stage`;
    assert.ok(isInside(piece, STAGE), where);
  });
}

function _assertRowsHoldTheirParts({ drawn, input, name }: Scene): void {
  const bands = input.crates.map(({ id }) => {
    return _getBand({ drawn, crateId: id });
  });
  bands.slice(1).forEach((band, index) => {
    assert.ok(!isOverlapping(band, bands[index]), `${name}: ${index}`);
  });
  drawn.containers.forEach(({ id, y }, row) => {
    const { top, bottom } = bands[row];
    assert.ok(top <= y - 13 && bottom >= y + 13, `${name}: row ${row}`);
    const container = getUnion(
      drawn.ink.filter(({ data }) => {
        return data["data-moving-container"] === id;
      }),
    )!;
    assert.ok(isInside(container, bands[row]), `${name}: ${row} leaves`);
    const texts = _getRowTexts({ drawn, crate: input.crates[row], row });
    texts.forEach((text) => {
      assert.ok(isInside(text, bands[row]), `${name}: ${text.label}`);
    });
  });
}

/** Open facts stand inside an outline and all others outside. */
function _assertEmphasisCoversNoFact({ drawn, name }: Scene): void {
  const outlines = drawn.ink.filter(isEmphasis);
  assert.ok(outlines.length > 0, `${name}: no emphasis`);
  outlines.forEach((outline) => {
    const { "data-container": crateId } = outline.data;
    const band = _getBand({ drawn, crateId });
    assert.ok(isInside(outline, band), `${name}: leaves row ${crateId}`);
    drawn.facts.forEach(({ ink, crateId: owner, stopId }) => {
      ink.forEach((piece) => {
        assert.ok(
          owner !== crateId || !isOverlapping(outline, piece),
          `${name}: outline on ${crateId} at ${stopId}`,
        );
      });
    });
  });
}

test("the facts of every row keep to it, on every frame", () => {
  (["default", "changed", "dense", "five", "five-at-signs"] as const).forEach(
    (inputName) => {
      const input = withoutGlobe(INPUTS[inputName]);
      getFrames({ from: 12, to: 167, step: 5 })
        .concat(getFrames({ from: 60, to: 70 }))
        .concat(getFrames({ from: 104, to: 116 }))
        .forEach((frame) => {
          _assertFactsKeepTheirRow({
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
        drawn: _readScene({ frame, input, themeName }),
        input,
        name: `${themeName} ${inputName} f${frame}`,
      });
    });
  });
}

themeNames.forEach((themeName) => {
  const cases = ALL_CASES.filter((testCase) => {
    return testCase.themeName === themeName;
  });

  test(`facts keep to their row: ${themeName}`, () => {
    _forEachScene({ cases, check: _assertFactsKeepTheirRow });
  });

  test(`stop headings stand over their columns: ${themeName}`, () => {
    _forEachScene({ cases, check: _assertHeadingsStandOverStops });
  });

  test(`no word meets a line, a mark or another word: ${themeName}`, () => {
    _forEachScene({ cases, check: _assertWordsStandFree });
  });

  test(`rows stay apart and hold what is theirs: ${themeName}`, () => {
    _forEachScene({ cases, check: _assertRowsHoldTheirParts });
  });

  test(`the emphasis covers no fact: ${themeName}`, () => {
    cases.forEach(({ inputName }) => {
      const input = withoutGlobe(INPUTS[inputName]);
      const drawn = _readScene({ frame: 127, input, themeName });
      const name = `${themeName} ${inputName}`;
      _assertEmphasisCoversNoFact({ drawn, input, name });
    });
  });
});

test("an ID keeps its place beside its container on the whole way", () => {
  (["five", "five-at-signs", "dense", "default"] as const).forEach(
    (inputName) => {
      const input = withoutGlobe(INPUTS[inputName]);
      getFrames({ from: 32, to: 150, step: 6 }).forEach((frame) => {
        const drawn = readFrame({ frame, input });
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
    },
  );
});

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
    const { top, bottom } = _getBand({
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
