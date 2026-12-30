import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getPaintedInkFromMarkup,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { SNAPSHOT_INPUTS, snapshotStage } from "./snapshotStage";
import type { Input } from "../PublicationSnapshotSlice.schema";

const { draw, makeElement, timingThemes } = snapshotStage;
type Shot = { input?: Input; frame: number; themeName?: string };

/** The left edge of the published card. */
const CARD_LEFT = 492;
/** The left edge of the copy, where a line ends. */
const COPY_LEFT = 504;

function _draw({
  input = SNAPSHOT_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
}

/** The values of the source or of the copy, by cell, as painted. */
function _getValues({
  name,
  ...shot
}: Readonly<Shot & { name: "live" | "snapshot" }>): Record<string, string> {
  const pattern = new RegExp(
    `data-${name}-cell="([^"]*)" data-value="([^"]*)"`,
    "g",
  );
  return Object.fromEntries(
    [..._draw(shot).matchAll(pattern)].map(([, cell, value]) => {
      return [cell, value];
    }),
  );
}

/** The words painted on the side of the published card, from top to bottom. */
function _getCardWords(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(_draw(shot))
    .filter(({ left, top }) => {
      return left >= CARD_LEFT && top > 95;
    })
    .sort((one, other) => {
      return one.bottom - other.bottom || one.left - other.left;
    })
    .map(({ label }) => {
      return label;
    });
}

function _getMarked({
  name,
  ...shot
}: Readonly<Shot & { name: string }>): Ink[] {
  return getPaintedInkFromMarkup(_draw(shot)).filter(({ data }) => {
    return data[name] !== undefined;
  });
}

test("rows arrive in the order of the choice, on f65 and f87", () => {
  timingThemes.forEach((themeName) => {
    const name = "snapshot";
    [12, 43, 44, 57, 64, 64.75].forEach((frame) => {
      const shot = { frame, themeName };
      assert.deepEqual(_getValues({ name, ...shot }), {}, themeName);
      assert.deepEqual(_getCardWords(shot), ["Site", "Items"], themeName);
    });
    [65, 75.5, 86, 86.75].forEach((frame) => {
      const values = { "a:site": "West", "a:items": "12" };
      assert.deepEqual(_getValues({ name, frame, themeName }), values);
    });
    assert.deepEqual(_getValues({ name, frame: 87, themeName }), {
      "a:site": "West",
      "a:items": "12",
      "b:site": "East",
      "b:items": "8",
    });
  });
});

test("four rows share the same frames, one after the other", () => {
  const input = SNAPSHOT_INPUTS.dense;
  [54, 65, 76, 87].forEach((contact, index) => {
    const count = (frame: number): number => {
      const copies = _getValues({ name: "snapshot", input, frame });
      return Object.keys(copies).length;
    };
    assert.equal(count(contact - 0.25), 4 * index);
    assert.equal(count(contact), 4 * (index + 1));
  });
});

test("one line at a time leads a row to its place and is gone by f88", () => {
  timingThemes.forEach((themeName) => {
    const name = "data-copy-source-row";
    getQuarterFrames({ from: 40, to: 90 }).forEach((frame) => {
      const lines = _getMarked({ name, frame, themeName });
      const rows = new Set(
        lines.map(({ data }) => {
          return data[name];
        }),
      );
      const where = `${themeName} f${frame}`;
      const leaving = frame > 65 && frame < 66;
      assert.equal(
        rows.size,
        frame < 44 || frame >= 88 ? 0 : leaving ? rows.size : 1,
        where,
      );
      const reach = Math.max(
        0,
        // A round end reaches half of the line's weight past its point.
        ...lines.map(({ right, top, bottom, left }) => {
          return right - Math.min(bottom - top, right - left) / 2;
        }),
      );
      const isThere = [65, 87].some((contact) => {
        return frame >= contact && frame < contact + 1;
      });
      assert.equal(reach > COPY_LEFT - 1e-6, isThere, `${where} ${reach}`);
    });
  });
});

test("title, revision and audience close the card on f88", () => {
  const head = ["Published sample", "Revision 1", "Internal"];
  timingThemes.forEach((themeName) => {
    [44, 80, 87, 87.75].forEach((frame) => {
      const words = _getCardWords({ frame, themeName });
      assert.ok(
        !head.some((label) => {
          return words.includes(label);
        }),
        `${themeName} f${frame}`,
      );
      const card = _getMarked({
        name: "data-published-card",
        frame,
        themeName,
      });
      assert.deepEqual(card, []);
    });
    const words = _getCardWords({ frame: 88, themeName });
    assert.ok(
      head.every((label) => {
        return words.includes(label);
      }),
      themeName,
    );
    const settled = _draw({ frame: 112, themeName });
    assert.equal(_draw({ frame: 112.75, themeName }), settled, themeName);
  });
});

test("the source says 12 until f122 and 15 from f123, the copy always 12", () => {
  timingThemes.forEach((themeName) => {
    const read = (frame: number): string[] => {
      return (["live", "snapshot"] as const).map((name) => {
        return _getValues({ name, frame, themeName })["a:items"];
      });
    };
    [88, 113, 122, 122.75].forEach((frame) => {
      assert.deepEqual(read(frame), ["12", "12"], `${themeName} f${frame}`);
      assert.ok(!_draw({ frame, themeName }).includes(">15<"));
    });
    [123, 123.5, 134, 165].forEach((frame) => {
      assert.deepEqual(read(frame), ["15", "12"], `${themeName} f${frame}`);
    });
  });
});

test("the edited pair is marked, the source first and the copy with the edit", () => {
  const name = "data-edit-mark";
  timingThemes.forEach((themeName) => {
    const getMarks = (frame: number): string[] => {
      const marks = _getMarked({ name, frame, themeName }).map(({ data }) => {
        return data[name];
      });
      return [...new Set(marks)];
    };
    assert.deepEqual(getMarks(112.75), [], themeName);
    assert.deepEqual(getMarks(113), ["source"], themeName);
    assert.deepEqual(getMarks(122.75), ["source"], themeName);
    assert.deepEqual(getMarks(123), ["source", "copy"], themeName);
    const settled = _draw({ frame: 134, themeName });
    [140, 145.5, 150, 165].forEach((frame) => {
      assert.equal(_draw({ frame, themeName }), settled, themeName);
    });
  });
});

test("only chosen cells get an outline, all of them by f43", () => {
  timingThemes.forEach((themeName) => {
    const getChosen = (frame: number): string[] => {
      const name = "data-chosen-cell";
      const cells = _getMarked({ name, frame, themeName }).map(
        ({ data, opacity }) => {
          return `${data[name]} ${opacity > 0.99}`;
        },
      );
      return [...new Set(cells)].sort();
    };
    assert.deepEqual(getChosen(12.75), [], themeName);
    assert.deepEqual(
      getChosen(43),
      ["a:items true", "a:site true", "b:items true", "b:site true"],
      themeName,
    );
  });
});

test("the changed choice reads East 8, West 12 and leaves an empty source", () => {
  const input = SNAPSHOT_INPUTS.changed;
  const shot = { input, frame: 150 };
  assert.deepEqual(_getCardWords(shot).slice(-6), [
    "Items",
    "Site",
    "8",
    "East",
    "12",
    "West",
  ]);
  assert.equal(_getValues({ name: "live", ...shot })["a:items"], "");
  const words = getWordsFromMarkup(_draw(shot));
  const getWord = (label: string) => {
    const word = words.find((other) => {
      return other.label === label && other.left >= CARD_LEFT;
    });
    assert.ok(word, label);
    return word;
  };
  assert.ok(getWord("8").left < getWord("East").left);
  assert.ok(getWord("8").top < getWord("12").top);
  assert.ok(getWord("Public"));
  ["Review", "Draft", "Internal note", "Internal"].forEach((label) => {
    assert.ok(!words.some(propEq("label", label)), label);
  });
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 44, 87, 65, 12, 123, 60, 88, 179, 0, 113];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: SNAPSHOT_INPUTS.default });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
