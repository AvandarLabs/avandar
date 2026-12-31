import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getPaintedInkFromMarkup,
  getUnion,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { PERMISSION_INPUTS, permissionStage } from "./permissionStage";
import type { Input } from "../EffectivePermissionGrants.schema";

const { draw, makeElement, timingThemes } = permissionStage;
type Shot = { input?: Input; frame: number; themeName?: string };

const REASONS = ["Restricted app default", "Ineligible"];

function _draw({
  input = PERMISSION_INPUTS.default,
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
  return getWordsFromMarkup(_draw(shot)).map(prop("label"));
}

function _getReasons(shot: Readonly<Shot>): string[] {
  return _getLabels(shot).filter((label) => {
    return REASONS.includes(label);
  });
}

/** The painted box of everything with a data attribute at a value. */
function _findBox({
  mark,
  ...shot
}: Readonly<Shot & { mark: [string, string] }>) {
  return getUnion(
    getPaintedInkFromMarkup(_draw(shot)).filter(({ data }) => {
      return data[mark[0]] === mark[1];
    }),
  );
}

function _getMiddle(shot: Readonly<Shot & { mark: [string, string] }>) {
  const box = _findBox(shot);
  assert.ok(box, `${shot.mark.join(" ")} at f${shot.frame}`);
  return {
    x: Math.round((box.left + box.right) / 2),
    y: Math.round(((box.top + box.bottom) / 2) * 10) / 10,
  };
}

const RING: [string, string] = ["data-result-marker", "true"];

test("the ring waits apart from the ladder while the required mark is pinned", () => {
  timingThemes.forEach((themeName) => {
    [12, 34, 69].forEach((frame) => {
      const ring = _getMiddle({ frame, themeName, mark: RING });
      assert.ok(ring.y > 470, `${themeName} f${frame}: ${ring.y}`);
    });
  });
  const mark: [string, string] = ["data-required-notch", "editor"];
  const pinned = _findBox({ frame: 0, mark });
  [20, 60, 120, 139, 165].forEach((frame) => {
    assert.deepEqual(_findBox({ frame, mark }), pinned);
  });
  [12, 60, 150].forEach((frame) => {
    const labels = _getLabels({ frame });
    assert.ok(labels.includes("Required") && labels.includes("Effective"));
  });
});

test("grants stand on the lowest line until f35 and at their roles by f57", () => {
  const getHeights = (shot: Readonly<Shot>): number[] => {
    return ["app", "team", "direct"].map((id) => {
      return _getMiddle({ ...shot, mark: ["data-grant-token", id] }).y;
    });
  };
  timingThemes.forEach((themeName) => {
    const low = getHeights({ frame: 34.75, themeName });
    assert.deepEqual(low, [440, 440, 440], themeName);
    const first = getHeights({ frame: 36, themeName });
    assert.ok(first[0] < 440, themeName);
    const settled = getHeights({ frame: 57, themeName });
    assert.deepEqual(settled, [260, 350, 170], themeName);
  });
});

test("each grant that does not count says why, from f58 and by f69", () => {
  timingThemes.forEach((themeName) => {
    assert.deepEqual(_getReasons({ frame: 57.75, themeName }), []);
    assert.ok(_getReasons({ frame: 58, themeName }).length > 0);
    assert.deepEqual(_getReasons({ frame: 69, themeName }), REASONS);
    assert.doesNotMatch(_draw({ frame: 69, themeName }), / opacity="0/);
  });
  const { bothReasons, none, directAdmin, changed } = PERMISSION_INPUTS;
  const getAt69 = (input: Input) => {
    return _getReasons({ input, frame: 69 });
  };
  assert.deepEqual(getAt69(bothReasons), [...REASONS, "Ineligible"]);
  assert.deepEqual(getAt69(none), [...REASONS, "Ineligible", "Ineligible"]);
  assert.deepEqual(getAt69(directAdmin), ["Restricted app default"]);
  assert.deepEqual(getAt69(changed), ["Ineligible"]);
});

test("each reason has a sign of its own and a grant that counts has a tick", () => {
  const getSigns = (input: Input) => {
    return _getMarked({ name: "data-grant-sign", input, frame: 69 });
  };
  const { default: usual, bothReasons } = PERMISSION_INPUTS;
  assert.deepEqual(getSigns(usual), ["restricted", "counts", "ineligible"]);
  assert.deepEqual(getSigns(bothReasons), [
    "restricted",
    "ineligible",
    "counts",
    "ineligible",
  ]);
});

test("only the best grants that count are traced, all of those that tie", () => {
  const name = "data-best-grant";
  timingThemes.forEach((themeName) => {
    assert.deepEqual(_getMarked({ name, frame: 69.75, themeName }), []);
    assert.deepEqual(_getMarked({ name, frame: 70, themeName }), ["team"]);
  });
  const getBest = (input: Input) => {
    return _getMarked({ name, input, frame: 129 });
  };
  assert.deepEqual(getBest(PERMISSION_INPUTS.tied), ["one", "two"]);
  assert.deepEqual(getBest(PERMISSION_INPUTS.dense), ["g2"]);
  assert.deepEqual(getBest(PERMISSION_INPUTS.none), []);
  assert.deepEqual(
    _getMarked({
      name: "data-trace",
      input: PERMISSION_INPUTS.none,
      frame: 129,
    }),
    [],
  );
});

test("the ring rests at the best role by f129, before anything compares it", () => {
  const cases = [
    { input: PERMISSION_INPUTS.default, y: 350 },
    { input: PERMISSION_INPUTS.changed, y: 260 },
    { input: PERMISSION_INPUTS.directAdmin, y: 170 },
    { input: PERMISSION_INPUTS.none, y: 440 },
  ];
  timingThemes.forEach((themeName) => {
    cases.forEach(({ input, y }) => {
      const shot = { input, themeName, mark: RING };
      assert.equal(_getMiddle({ ...shot, frame: 129 }).y, y, themeName);
      assert.equal(_getMiddle({ ...shot, frame: 165 }).y, y, themeName);
    });
    const name = "data-comparison";
    assert.deepEqual(_getMarked({ name, frame: 129.75, themeName }), []);
    assert.equal(_getMarked({ name, frame: 131, themeName }).length, 1);
    assert.equal(
      _draw({ frame: 138, themeName }),
      _draw({ frame: 138.75, themeName }),
    );
  });
});

test("the ring moves evenly and never leaves its column", () => {
  [PERMISSION_INPUTS.default, PERMISSION_INPUTS.directAdmin].forEach(
    (input) => {
      const middles = Array.from({ length: 80 }, (_, index) => {
        return _getMiddle({ input, frame: 60 + index, mark: RING });
      });
      const steps = middles.slice(1).map(({ x, y }, index) => {
        assert.equal(x, middles[index].x);
        assert.ok(y <= middles[index].y);
        return middles[index].y - y;
      });
      assert.ok(Math.max(...steps) < 30, `${Math.max(...steps)}`);
    },
  );
});

test("the verdict is there on f139, whole, and not a moment earlier", () => {
  const { denied, allowed } = PERMISSION_INPUTS.default.labels;
  timingThemes.forEach((themeName) => {
    const early = _getLabels({ frame: 138.75, themeName });
    assert.ok(!early.includes(denied) && !early.includes(allowed));
    assert.ok(_getLabels({ frame: 139, themeName }).includes(denied));
    assert.equal(
      _draw({ frame: 139, themeName }),
      _draw({ frame: 165, themeName }),
      themeName,
    );
  });
  const { changed, directAdmin, none } = PERMISSION_INPUTS;
  assert.ok(_getLabels({ input: changed, frame: 139 }).includes(allowed));
  assert.ok(_getLabels({ input: directAdmin, frame: 139 }).includes(allowed));
  assert.ok(_getLabels({ input: none, frame: 139 }).includes(denied));
});

test("without a grant that counts the word for none stands at the ring", () => {
  const input = PERMISSION_INPUTS.none;
  const getNumNone = (frame: number): number => {
    return _getLabels({ input, frame }).filter((label) => {
      return label === input.labels.none;
    }).length;
  };
  assert.equal(getNumNone(69), 1);
  assert.equal(getNumNone(108), 2);
  assert.equal(getNumNone(165), 2);
});

test("hidden grants go after their reason, and nothing else moves", () => {
  const { hidden, default: shown } = PERMISSION_INPUTS;
  timingThemes.forEach((themeName) => {
    assert.equal(
      _draw({ input: hidden, frame: 69, themeName }),
      _draw({ input: shown, frame: 69, themeName }),
    );
    const labels = _getLabels({ input: hidden, frame: 80, themeName });
    assert.ok(!labels.includes("App default"), themeName);
    assert.ok(!labels.includes("Ineligible"), themeName);
    assert.ok(labels.includes("Team share"), themeName);
  });
  const getKept = (input: Input) => {
    return getWordsFromMarkup(_draw({ input, frame: 150 })).map((word) => {
      return [word.label, word.left, word.top, word.right, word.bottom].join();
    });
  };
  const all = getKept(shown);
  getKept(hidden).forEach((word) => {
    assert.ok(all.includes(word), word);
  });
  ["data-effective-role", "data-allowed", "data-best-grant"].forEach((name) => {
    assert.deepEqual(
      _getMarked({ name, input: hidden, frame: 150 }),
      _getMarked({ name, input: shown, frame: 150 }),
    );
  });
});

test("nothing of a hidden grant is left once the best one is traced", () => {
  timingThemes.forEach((themeName) => {
    const input = PERMISSION_INPUTS.hidden;
    ["app", "direct"].forEach((id) => {
      const mark: [string, string] = ["data-grant-id", id];
      assert.ok(_findBox({ input, frame: 69, themeName, mark }), themeName);
      [80, 97, 129, 150].forEach((frame) => {
        assert.equal(
          _findBox({ input, frame, themeName, mark }),
          undefined,
          `${themeName} ${id} f${frame}`,
        );
      });
    });
    const mark: [string, string] = ["data-grant-id", "team"];
    assert.ok(_findBox({ input, frame: 150, themeName, mark }), themeName);
  });
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 35, 138, 139, 12, 105, 58, 57.75, 179, 0, 74, 120];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: PERMISSION_INPUTS.tied });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
