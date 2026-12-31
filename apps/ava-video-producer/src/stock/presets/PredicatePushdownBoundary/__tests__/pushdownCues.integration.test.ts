import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getWordContrastsFromMarkup } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getPaintedInkFromMarkup,
  getUnion,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  BORDER_X,
  getMarkValues,
  PUSHDOWN_INPUTS,
  pushdownStage,
} from "./pushdownStage";
import type { Input } from "../PredicatePushdownBoundary.schema";

const { draw, makeElement, paintThemes, timingThemes } = pushdownStage;
type Shot = { input?: Input; frame: number; themeName?: string };

/** The frame of the beat that a film's beat shows the preset on. */
const FILM = { from: 12, speed: 0.85, last: 150 };

function _draw({
  input = PUSHDOWN_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
}

function _getValues({
  name,
  ...shot
}: Readonly<Shot & { name: string }>): string[] {
  return getMarkValues({ markup: _draw(shot), name });
}

function _getWords(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(_draw(shot)).map(prop("label"));
}

/** The box around everything painted under one mark, or undefined. */
function _getBox({
  name,
  value,
  ...shot
}: Readonly<Shot & { name: string; value?: string }>): Box | undefined {
  return getUnion(
    getPaintedInkFromMarkup(_draw(shot)).filter(({ data }) => {
      const found = data[`data-${name}`];
      return found !== undefined && (value === undefined || found === value);
    }),
  );
}

test("the condition starts at the query and docks at the source on f65", () => {
  timingThemes.forEach((themeName) => {
    const getBadge = (frame: number): Box => {
      const box = _getBox({ name: "predicate", frame, themeName });
      assert.ok(box, `${themeName} f${frame}`);
      return box;
    };
    const start = getBadge(37);
    assert.ok(start.left > BORDER_X, themeName);
    assert.deepEqual(getBadge(20), start, themeName);
    assert.ok(getBadge(64).left > getBadge(65).left, themeName);
    const docked = getBadge(65);
    assert.ok(docked.right < BORDER_X, themeName);
    [66.5, 90, 150, 165].forEach((frame) => {
      assert.deepEqual(getBadge(frame), docked, `${themeName} f${frame}`);
    });
  });
});

test("no row is judged before the condition is docked, all are by f87", () => {
  timingThemes.forEach((themeName) => {
    [14, 38, 50, 64, 65, 65.7].forEach((frame) => {
      const where = `${themeName} f${frame}`;
      const shot = { frame, themeName };
      assert.deepEqual(_getValues({ name: "gate", ...shot }), [], where);
      assert.deepEqual(_getValues({ name: "pass", ...shot }), [], where);
      assert.ok(!_getWords(shot).includes("Remain at source"), where);
    });
    const shot = { frame: 87, themeName };
    assert.deepEqual(_getValues({ name: "gate", ...shot }), ["a", "c"]);
    assert.deepEqual(_getValues({ name: "pass", ...shot }), ["b", "d"]);
    assert.ok(_getWords(shot).includes("Remain at source"), themeName);
    assert.ok(_getWords(shot).includes("2 records"), themeName);
    const none = _getValues({ name: "transfer-row", ...shot });
    assert.deepEqual(none, [], themeName);
  });
});

test("copies land in order on f106 and f118 and never move again", () => {
  timingThemes.forEach((themeName) => {
    const getTotals = (frame: number): string[] => {
      return _getValues({ name: "transferred", frame, themeName });
    };
    (
      [
        ["b", 106],
        ["d", 118],
      ] as const
    ).forEach(([value, landing], index) => {
      const getCopy = (frame: number): Box => {
        const name = "transfer-row";
        const box = _getBox({ name, value, frame, themeName });
        assert.ok(box, `${themeName} ${value} f${frame}`);
        return box;
      };
      const landed = getCopy(landing);
      assert.ok(landed.left > BORDER_X, themeName);
      assert.notDeepEqual(getCopy(landing - 1), landed, themeName);
      [landing + 0.35, 124, 131, 139, 150, 165].forEach((frame) => {
        assert.deepEqual(getCopy(frame), landed, `${themeName} f${frame}`);
      });
      assert.deepEqual(getTotals(landing - 0.15), [`${index}`], themeName);
      assert.deepEqual(getTotals(landing), [`${index + 1}`], themeName);
    });
    const getSeen = (frame: number): string | undefined => {
      const rows = _getWords({ frame, themeName }).filter((word) => {
        return / records?$/u.test(word);
      });
      return rows[2];
    };
    assert.equal(getSeen(105.85), undefined, themeName);
    assert.equal(getSeen(106), "1 record", themeName);
    assert.equal(getSeen(117.05), "1 record", themeName);
    assert.equal(getSeen(118), "2 records", themeName);
  });
});

test("the count keeps its size and place as its first copy gets company", () => {
  // The longer count may need a smaller size than the shorter one.
  const input = {
    ...PUSHDOWN_INPUTS.default,
    metric: { ...PUSHDOWN_INPUTS.default.metric, rowUnit: "case file records" },
  };
  [...timingThemes, ...paintThemes].forEach((themeName) => {
    const [one, two] = [
      { frame: 112, text: "1 case file record" },
      { frame: 118, text: "2 case file records" },
    ].map(({ frame, text }) => {
      const markup = _draw({ input, frame, themeName });
      const count = getWordContrastsFromMarkup({ markup, ground: "#000000" })
        .filter(({ label }) => {
          return text.startsWith(label);
        })
        .at(-1);
      assert.ok(count, `${themeName} f${frame}`);
      return { fontSize: count.fontSize, left: count.left, top: count.top };
    });
    assert.deepEqual(one, two, themeName);
  });
});

test("eight copies share the same frames, each in its own place", () => {
  const input = PUSHDOWN_INPUTS.allMatch;
  [106, 108, 109, 111, 113, 115, 116, 118].forEach((landing, index) => {
    const name = "transferred";
    assert.deepEqual(_getValues({ name, input, frame: landing }), [
      `${index + 1}`,
    ]);
    assert.deepEqual(_getValues({ name, input, frame: landing - 0.5 }), [
      `${index}`,
    ]);
  });
});

test("nothing fits: an empty tray and a zero on f106, and no copy at all", () => {
  const input = PUSHDOWN_INPUTS.noMatch;
  timingThemes.forEach((themeName) => {
    const getEmpty = (frame: number): string[] => {
      return _getValues({ name: "empty-tray", input, frame, themeName });
    };
    assert.deepEqual(getEmpty(105.85), [], themeName);
    assert.deepEqual(getEmpty(106), ["true"], themeName);
    assert.ok(
      !_getWords({ input, frame: 105, themeName }).includes("0 records"),
    );
    const words = _getWords({ input, frame: 106, themeName });
    assert.ok(words.includes("0 records"), themeName);
    assert.ok(words.includes("Transferred rows"), themeName);
    [90, 106, 150].forEach((frame) => {
      const shot = { input, frame, themeName };
      assert.deepEqual(_getValues({ name: "transfer-row", ...shot }), []);
    });
  });
  const quiet = { ...input, showTotals: false };
  assert.deepEqual(
    _getValues({ name: "empty-tray", input: quiet, frame: 150 }),
    ["true"],
  );
  assert.ok(!_getWords({ input: quiet, frame: 150 }).includes("0 records"));
});

test("one match lands on f106, also among fractions below zero", () => {
  const input = PUSHDOWN_INPUTS.fractions;
  const name = "transferred";
  assert.deepEqual(_getValues({ name, input, frame: 105.7 }), ["0"]);
  [106, 118, 150].forEach((frame) => {
    assert.deepEqual(_getValues({ name, input, frame }), ["1"]);
    assert.deepEqual(_getValues({ name: "transfer-row", input, frame }), ["b"]);
    const words = _getWords({ input, frame });
    assert.ok(words.includes("1 record"), `f${frame}`);
    assert.ok(!words.includes("1 records"), `f${frame}`);
  });
});

test("at most 4 takes the row that is 4, and hidden totals keep the words", () => {
  const input = PUSHDOWN_INPUTS.changed;
  const shot = { input, frame: 150 };
  assert.deepEqual(_getValues({ name: "transfer-row", ...shot }), ["a", "c"]);
  const words = _getWords(shot);
  ["Source system", "Remain at source", "Transferred rows"].forEach((word) => {
    assert.ok(words.includes(word), word);
  });
  assert.ok(
    !words.some((word) => {
      return word.includes("records");
    }),
  );
});

test("the rows at the source keep place and strength in every frame", () => {
  timingThemes.forEach((themeName) => {
    const getRow = ({ value, frame }: { value: string; frame: number }) => {
      return getPaintedInkFromMarkup(_draw({ frame, themeName }))
        .filter(({ data }) => {
          return data["data-source-row"] === value;
        })
        .slice(0, 3)
        .map(({ left, top, right, bottom, opacity, color }) => {
          return [left, top, right, bottom, opacity, color];
        });
    };
    ["a", "b", "c", "d"].forEach((value) => {
      const first = getRow({ value, frame: 37 });
      assert.ok(first.length > 0);
      [65, 87, 95.3, 106, 112, 124, 150, 165].forEach((frame) => {
        const where = `${themeName} ${value} f${frame}`;
        assert.deepEqual(getRow({ value, frame }), first, where);
      });
    });
  });
});

test("a film's fractional frames show the same order, settled at f150", () => {
  timingThemes.forEach((themeName) => {
    for (let beat = 0; beat <= 170; beat += 1) {
      const frame = Math.min(FILM.last, FILM.from + FILM.speed * beat);
      const [arrived] = _getValues({ name: "transferred", frame, themeName });
      const expected = frame >= 118 ? 2 : frame >= 106 ? 1 : 0;
      assert.equal(Number(arrived ?? 0), expected, `${themeName} f${frame}`);
    }
    const settled = _draw({ frame: 122, themeName });
    [130.35, 139.5, 150, 165].forEach((frame) => {
      assert.equal(_draw({ frame, themeName }), settled, themeName);
    });
  });
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 44, 106, 65, 12, 118, 87, 97, 179, 0, 113];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: PUSHDOWN_INPUTS.default });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
