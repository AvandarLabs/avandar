import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getPaintedInkFromMarkup,
  getUnion,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { REFRESH_INPUTS, refreshStage } from "./refreshStage";
import type { Input } from "../StatePreservingSourceRefresh.schema";

const { draw, makeElement, timingThemes } = refreshStage;
type Shot = { input?: Input; frame: number; themeName?: string };

function _draw({
  input = REFRESH_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
}

/** The values of a data attribute, in the order they are painted. */
function _getMarked({
  name,
  ...shot
}: Readonly<Shot & { name: string }>): string[] {
  const pattern = new RegExp(`${name}="([^"]*)"`, "g");
  return [..._draw(shot).matchAll(pattern)].map(([, value]) => {
    return value;
  });
}

function _getLabels(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(_draw(shot)).map(prop("label"));
}

/** The painted box of everything with a data attribute at a value. */
function _getBox({
  mark,
  ...shot
}: Readonly<Shot & { mark: [string, string] }>) {
  const box = getUnion(
    getPaintedInkFromMarkup(_draw(shot)).filter(({ data }) => {
      return data[mark[0]] === mark[1];
    }),
  );
  assert.ok(box, `${mark.join(" ")} at f${shot.frame}`);
  return box;
}

test("each incoming row shows in a rail of its own beside its case", () => {
  timingThemes.forEach((themeName) => {
    const name = "data-source-row";
    assert.deepEqual(_getMarked({ name, frame: 35.75, themeName }), []);
    assert.ok(_getMarked({ name, frame: 36, themeName }).length > 0);
    assert.deepEqual(_getMarked({ name, frame: 67, themeName }), ["a", "b"]);
    assert.doesNotMatch(_draw({ frame: 67, themeName }), / opacity="0/);
  });
  ["a", "b"].forEach((id) => {
    const row = _getBox({ frame: 67, mark: ["data-source-row", id] });
    const shell = _getBox({ frame: 67, mark: ["data-case-shell", id] });
    assert.ok(row.right < shell.left - 12);
    assert.equal(row.top, shell.top);
    assert.equal(row.bottom, shell.bottom);
  });
});

test("what will change is marked between the rail and the case from f68", () => {
  const name = "data-planned";
  timingThemes.forEach((themeName) => {
    assert.deepEqual(_getMarked({ name, frame: 67.75, themeName }), []);
    assert.ok(_getMarked({ name, frame: 68, themeName }).length > 0);
    const planned = ["changed", "same", "missing"];
    assert.deepEqual(_getMarked({ name, frame: 105, themeName }), planned);
    assert.doesNotMatch(_draw({ frame: 105, themeName }), / opacity="0/);
  });
  ["changed", "same", "missing"].forEach((kind, index) => {
    const mark = _getBox({ frame: 105, mark: [name, kind] });
    const shell = _getBox({
      frame: 105,
      mark: ["data-case-shell", "abc"[index]],
    });
    assert.ok(mark.left > 216 && mark.right < shell.left);
    assert.ok(mark.top > shell.top && mark.bottom < shell.bottom);
  });
});

test("nothing is applied before f139 and all of it is on that frame", () => {
  const getState = (shot: Readonly<Shot>) => {
    return {
      labels: _getMarked({ name: "data-label", ...shot }),
      missing: _getMarked({ name: "data-missing", ...shot }),
      count: _getMarked({ name: "data-write-count", ...shot }),
      heads: _getLabels(shot).filter((label) => {
        return label === "Before" || label === "After";
      }),
      notes: _getLabels(shot).filter((label) => {
        return ["Missing from this source", "No write needed"].includes(label);
      }),
    };
  };
  const before = {
    labels: ["Site A", "Site B", "Site C"],
    missing: ["false", "false", "false"],
    count: ["0"],
    heads: ["Before"],
    notes: [],
  };
  const after = {
    labels: ["Site A North", "Site B", "Site C"],
    missing: ["false", "false", "true"],
    count: ["2"],
    heads: ["After"],
    notes: ["No write needed", "Missing from this source"],
  };
  timingThemes.forEach((themeName) => {
    [12, 60, 100, 138, 138.75].forEach((frame) => {
      assert.deepEqual(getState({ frame, themeName }), before, themeName);
    });
    assert.deepEqual(getState({ frame: 139, themeName }), after, themeName);
    // Nothing of it fades: the first applied frame is the settled one.
    assert.equal(
      _draw({ frame: 139, themeName }),
      _draw({ frame: 165, themeName }),
      themeName,
    );
  });
});

test("the new name takes the very place of the old one", () => {
  const getLiveWord = (frame: number) => {
    return getWordsFromMarkup(_draw({ frame })).find(({ label, left }) => {
      return label.startsWith("Site A") && left > 240;
    });
  };
  const [old, renamed] = [getLiveWord(138), getLiveWord(139)];
  assert.ok(old && renamed);
  assert.deepEqual([old.label, renamed.label], ["Site A", "Site A North"]);
  assert.deepEqual([old.left, old.top], [renamed.left, renamed.top]);
});

test("the people's side is the same on every frame of every theme", () => {
  const getPaint = (shot: Readonly<Shot>) => {
    const isRight = ({ left }: { left: number }) => {
      return left > 590;
    };
    const markup = _draw(shot);
    return [
      getPaintedInkFromMarkup(markup).flatMap(({ data, ...ink }) => {
        const isHuman = isRight(ink) && data["data-write-count"] === undefined;
        return isHuman ? [ink] : [];
      }),
      getWordsFromMarkup(markup).flatMap(({ label, left, top, bottom }) => {
        const isHuman = isRight({ left }) && top < 540;
        return isHuman ? [{ label, left, top, bottom }] : [];
      }),
    ];
  };
  timingThemes.forEach((themeName) => {
    const first = getPaint({ frame: 12, themeName });
    [13, 20.5, 36, 51, 68, 105, 122, 138, 139, 150, 165].forEach((frame) => {
      assert.deepEqual(getPaint({ frame, themeName }), first, themeName);
    });
  });
});

test("the count names what it counts, and only writes are counted", () => {
  const settled = { frame: 150 };
  assert.deepEqual(_getMarked({ name: "data-counted", ...settled }), [
    "a",
    "c",
  ]);
  const labels = _getLabels(settled);
  assert.ok(labels.includes("1 Source-derived label"));
  assert.ok(labels.includes("1 Missing from this source"));
  assert.ok(!_getLabels({ frame: 138 }).includes("1 Source-derived label"));
  const input = REFRESH_INPUTS.fourRows;
  assert.deepEqual(
    _getMarked({ name: "data-write-count", input, frame: 139 }),
    ["4"],
  );
  assert.ok(
    _getLabels({ input, frame: 139 }).includes("2 Source-derived label"),
  );
});

test("the order of the source rows changes nothing", () => {
  [50, 90, 150].forEach((frame) => {
    const { reordered } = REFRESH_INPUTS;
    assert.equal(_draw({ frame, input: reordered }), _draw({ frame }));
  });
  const input = REFRESH_INPUTS.unchanged;
  const shot = { input, frame: 150 };
  assert.deepEqual(_getMarked({ name: "data-write-count", ...shot }), ["0"]);
  assert.deepEqual(_getMarked({ name: "data-counted", ...shot }), []);
  assert.deepEqual(_getMarked({ name: "data-record-row", ...shot }), [
    "a",
    "b",
    "c",
  ]);
});

test("without its count the refresh only loses the count and its marks", () => {
  const getRest = (shot: Readonly<Shot>): string => {
    const markup = _draw(shot).replace(
      /<g data-(?:counted|write-count)="[^"]*">.*?<\/g>/g,
      "",
    );
    assert.doesNotMatch(markup, /data-(?:counted|write-count)/);
    return markup;
  };
  [30, 90, 139, 150].forEach((frame) => {
    const { countOff } = REFRESH_INPUTS;
    const markup = _draw({ frame, input: countOff });
    assert.equal(markup, getRest({ frame }));
  });
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 36, 138, 139, 12, 105, 68, 67.75, 179, 0, 100];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: REFRESH_INPUTS.fourRows });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
