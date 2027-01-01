import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getPaintedInkFromMarkup,
  getUnion,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { OUTBOX_INPUTS, outboxStage } from "./outboxStage";
import type { Input } from "../AtomicOutboxCommit.schema";

const { draw, getTheme, makeElement, timingThemes } = outboxStage;
type Shot = { input?: Input; frame: number; themeName?: string };

function _draw({
  input = OUTBOX_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
}

/** The values of a data attribute, in the order they are painted. */
function _getMarked({
  name,
  ...shot
}: Readonly<Shot & { name: string }>): string[] {
  const pattern = new RegExp(` ${name}="([^"]*)"`, "g");
  return [..._draw(shot).matchAll(pattern)].map(([, value]) => {
    return value;
  });
}

function _getLabels(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(_draw(shot)).map(({ label }) => {
    return label;
  });
}

function _count({
  label,
  ...shot
}: Readonly<Shot & { label: string }>): number {
  return _getLabels(shot).filter((other) => {
    return other === label;
  }).length;
}

/** The painted box of the lines under both drafts. */
function _getWriteLines(shot: Readonly<Shot>) {
  return getUnion(
    getPaintedInkFromMarkup(_draw(shot)).filter(({ data }) => {
      return data["data-write-line"] !== undefined;
    }),
  );
}

/** The height of the clamp over both halves. */
function _getClampY(shot: Readonly<Shot>): number {
  const box = getUnion(
    getPaintedInkFromMarkup(_draw(shot)).filter(({ data }) => {
      return data["data-commit-latch"] !== undefined;
    }),
  );
  assert.ok(box);
  return (box.top + box.bottom) / 2;
}

test("the lasting state stands alone in one frame until f29", () => {
  timingThemes.forEach((themeName) => {
    [12, 28, 28.75].forEach((frame) => {
      const shot = { frame, themeName };
      assert.deepEqual(
        _getMarked({ name: "data-provisional-half", ...shot }),
        [],
      );
      assert.equal(_count({ label: "Provisional", ...shot }), 0);
      assert.equal(_count({ label: "Count 2", ...shot }), 1);
      assert.equal(_count({ label: "Count 3", ...shot }), 0);
      assert.deepEqual(
        _getMarked({ name: "data-durable-ticket", ...shot }),
        [],
      );
    });
    const name = "data-provisional-half";
    assert.ok(_getMarked({ name, frame: 29, themeName }).includes("local"));
  });
});

test("both drafts are written by f82 at every tempo, in whole letters", () => {
  timingThemes.forEach((themeName) => {
    [82, 96, 110.75].forEach((frame) => {
      const shot = { frame, themeName };
      assert.equal(_count({ label: "Count 3", ...shot }), 2, themeName);
      assert.equal(_count({ label: "Provisional", ...shot }), 2, themeName);
      assert.equal(_count({ label: "edit-a", ...shot }), 2, themeName);
    });
  });
  timingThemes.forEach((themeName) => {
    const whole = _getWriteLines({ frame: 110, themeName });
    assert.ok(whole);
    assert.deepEqual(_getWriteLines({ frame: 82, themeName }), whole);
  });
  const input = OUTBOX_INPUTS.joined;
  const { after, before } = input.change;
  const segments = [
    ...new Intl.Segmenter("und", { granularity: "grapheme" }).segment(after),
  ].map(({ segment }) => {
    return segment;
  });
  const prefixes = segments.map((_segment, index) => {
    return segments.slice(0, index + 1).join("");
  });
  const seen = new Set<string>();
  Array.from({ length: 110 }, (_, index) => {
    return index / 2 + 29;
  }).forEach((frame) => {
    _getMarked({ name: "data-literal-value", input, frame }).forEach((text) => {
      if (![before, input.change.id].includes(text)) {
        assert.ok(prefixes.includes(text), `f${frame}: ${text}`);
        seen.add(text);
      }
    });
  });
  assert.ok(seen.size > 3 && seen.has(after));
});

test("one clamp closes on the frame after the drafts and rests by f95", () => {
  timingThemes.forEach((themeName) => {
    const open = _getClampY({ frame: 0, themeName });
    assert.equal(_getClampY({ frame: 72.75, themeName }), open, themeName);
    const closed = _getClampY({ frame: 95, themeName });
    assert.ok(closed > open + 8, themeName);
    [96, 110, 111, 165].forEach((frame) => {
      assert.equal(_getClampY({ frame, themeName }), closed, themeName);
    });
  });
});

test("the finished drafts are held from f96, and nothing lasting changes", () => {
  timingThemes.forEach((themeName) => {
    const held = _draw({ frame: 96, themeName });
    [100, 105.5, 110, 110.75].forEach((frame) => {
      assert.equal(_draw({ frame, themeName }), held, themeName);
    });
  });
  const shot = { frame: 110.75 };
  assert.deepEqual(_getMarked({ name: "data-local-value", ...shot }), [
    "Count 2",
  ]);
  assert.deepEqual(_getMarked({ name: "data-durable-ticket", ...shot }), []);
  assert.deepEqual(_getMarked({ name: "data-commit-stamp", ...shot }), []);
  assert.equal(_count({ label: "Both committed", ...shot }), 0);
});

test("record, ticket, stamp and words commit on f111, and the drafts empty", () => {
  timingThemes.forEach((themeName) => {
    const shot = { frame: 111, themeName };
    const getOne = (name: string) => {
      return _getMarked({ name, ...shot });
    };
    assert.deepEqual(getOne("data-local-value"), ["Count 3"], themeName);
    assert.deepEqual(getOne("data-durable-ticket"), ["edit-a"], themeName);
    assert.equal(getOne("data-commit-stamp").length, 1, themeName);
    // One in the record and one in the ticket, none left in a draft.
    assert.equal(_count({ label: "Count 3", ...shot }), 2, themeName);
    assert.equal(_count({ label: "edit-a", ...shot }), 2, themeName);
    ["Count 2", "Provisional", "Before"].forEach((label) => {
      assert.equal(_count({ label, ...shot }), 0, `${themeName} ${label}`);
    });
    const getWords = (frame: number) => {
      return getWordsFromMarkup(_draw({ frame, themeName })).map((word) => {
        return [word.label, word.left, word.top].join();
      });
    };
    assert.ok(_getLabels(shot).includes("Both committed"), themeName);
    assert.deepEqual(getWords(111), getWords(165), themeName);
    assert.equal(
      _draw({ frame: 139, themeName }),
      _draw({ frame: 165, themeName }),
    );
  });
});

test("an abort empties the drafts, keeps the old state and has no commit color", () => {
  const { accent } = getTheme("classic").semantic.color;
  const input = OUTBOX_INPUTS.abort;
  Array.from({ length: 34 }, (_, index) => {
    return index * 5;
  }).forEach((frame) => {
    const markup = _draw({ input, frame }).toLowerCase();
    assert.ok(!markup.includes(accent.toLowerCase()), `f${frame}`);
    assert.doesNotMatch(markup, /data-(?:commit-stamp|durable-ticket)/);
    assert.match(markup, /data-local-value="count 2"/);
  });
  timingThemes.forEach((themeName) => {
    const shot = { input, frame: 111, themeName };
    assert.equal(_count({ label: "Neither committed", ...shot }), 1);
    assert.equal(_count({ label: "Count 2", ...shot }), 1);
    ["Count 3", "Provisional", "Both committed", "edit-a"].forEach((label) => {
      assert.equal(_count({ label, ...shot }), 0, label);
    });
    assert.deepEqual(_getMarked({ name: "data-abort-mark", ...shot }), [
      "true",
    ]);
  });
  const early = { input, frame: 110.75 };
  assert.equal(_count({ label: "Neither committed", ...early }), 0);
});

test("without its identifier only the painted identifier is gone", () => {
  const { hiddenId } = OUTBOX_INPUTS;
  const describe = (shot: Readonly<Shot>): string[] => {
    return getWordsFromMarkup(_draw(shot)).flatMap(({ label, left, top }) => {
      return label === "edit-a" ? [] : [[label, left, top].join()];
    });
  };
  [28, 82, 110, 111, 150].forEach((frame) => {
    const shot = { input: hiddenId, frame };
    assert.equal(_count({ label: "edit-a", ...shot }), 0, `f${frame}`);
    assert.deepEqual(describe(shot), describe({ frame }), `f${frame}`);
    const name = "data-correlation-id";
    assert.deepEqual(
      _getMarked({ name, ...shot }),
      _getMarked({ name, frame }),
    );
  });
  const name = "data-correlation-id";
  assert.deepEqual(_getMarked({ name, input: hiddenId, frame: 100 }), [
    "edit-a",
    "edit-a",
    "edit-a",
  ]);
});

test("blank and control characters reach the picture as they are", () => {
  const { changed, minimum } = OUTBOX_INPUTS;
  const name = "data-literal-value";
  assert.deepEqual(_getMarked({ name, input: changed, frame: 100 }), [
    "  ",
    "\n",
    "\n",
  ]);
  assert.deepEqual(_getMarked({ name, input: changed, frame: 150 }), ["  "]);
  assert.deepEqual(_getMarked({ name, input: minimum, frame: 150 }), [
    " ",
    "a",
    " ",
    "a",
  ]);
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 29, 110, 111, 12, 105, 60, 80, 179, 0, 125];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: OUTBOX_INPUTS.default });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
