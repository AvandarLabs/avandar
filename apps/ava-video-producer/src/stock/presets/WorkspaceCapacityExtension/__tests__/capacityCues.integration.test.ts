import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getEdgeFromMarkup,
  getPlacesFromMarkup,
  getTabsFromMarkup,
  listCapacityClashes,
} from "./capacityMarks";
import { CAPACITY_INPUTS, capacityStage } from "./capacityStage";
import type { Input } from "../WorkspaceCapacityExtension.schema";

const { draw, makeElement, timingThemes } = capacityStage;
type Shot = { input?: Input; frame: number; themeName?: string };

const OLD_LIMIT = "Demo starter allowance: 3";
const NEW_LIMIT = "Demo expanded allowance: 5";
const WAITING_Y = 419;
const SEATED_Y = 240;

function _draw({
  input = CAPACITY_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
}

function _getLabels(shot: Readonly<Shot>): string[] {
  return getWordsFromMarkup(_draw(shot)).map(({ label }) => {
    return label;
  });
}

/** Checks that a label comes on its cue frame, whole at once. */
function _assertComesWhole({
  label,
  cue,
  ...shot
}: Omit<Shot, "frame"> & { label: string; cue: number }): void {
  const where = `${shot.themeName} ${label}`;
  const early = _getLabels({ ...shot, frame: cue - 0.25 });
  assert.ok(!early.includes(label), `${where} is early`);
  const opacities = listWordOpacities(_draw({ ...shot, frame: cue }))
    .filter(propEq("label", label))
    .map(({ opacity }) => {
      return opacity;
    });
  assert.ok(opacities.length > 0 && Math.min(...opacities) >= 0.9, where);
}

/** Checks that a label starts to appear on its cue and is there by a frame. */
function _assertFadesIn({
  label,
  cue,
  last,
  ...shot
}: Omit<Shot, "frame"> & { label: string; cue: number; last: number }): void {
  const getOpacity = (frame: number) => {
    return listWordOpacities(_draw({ ...shot, frame })).find(
      propEq("label", label),
    )?.opacity;
  };
  const where = `${shot.themeName} ${label}`;
  assert.equal(getOpacity(cue - 0.25), undefined, `${where} is early`);
  assert.ok(getOpacity(cue)! > 0, `${where} is late`);
  assert.ok(getOpacity(last)! >= 0.9, `${where} is slow`);
}

/** The tabs that asked for a place. */
function _getWaiting({
  input = CAPACITY_INPUTS.default,
  ...shot
}: Readonly<Shot>) {
  return getTabsFromMarkup(_draw({ input, ...shot })).slice(
    input.existingResources.length,
  );
}

test("the choice comes at f40 and only then the edge moves", () => {
  timingThemes.forEach((themeName) => {
    _assertFadesIn({
      themeName,
      label: "Team chooses more capacity",
      cue: 40,
      last: 48,
    });
    const getEdge = (frame: number) => {
      return getEdgeFromMarkup(_draw({ frame, themeName }));
    };
    const [start, end] = [getEdge(12), getEdge(66)];
    assert.equal(end - start, 2 * 86, themeName);
    assert.equal(getEdge(40), start, themeName);
    [12, 40].forEach((frame) => {
      const places = getPlacesFromMarkup(_draw({ frame, themeName }));
      assert.deepEqual(places, { current: 3, extra: 0 }, themeName);
    });
    assert.ok(getEdge(64.75) < end, themeName);
    assert.equal(getEdge(65), end, themeName);
    getQuarterFrames({ from: 40, to: 66 }).reduce((before, frame) => {
      const edge = getEdge(frame);
      assert.ok(edge >= before && edge <= end, `${themeName} f${frame}`);
      return edge;
    }, start);
  });
});

test("the limit is the old one at f65 and the new one at f66", () => {
  timingThemes.forEach((themeName) => {
    [12, 40, 52, 65, 65.75].forEach((frame) => {
      const labels = _getLabels({ frame, themeName });
      assert.ok(labels.includes(OLD_LIMIT), `${themeName} f${frame}`);
    });
    _assertComesWhole({ themeName, label: NEW_LIMIT, cue: 66 });
    const labels = _getLabels({ frame: 66, themeName });
    assert.ok(!labels.includes(OLD_LIMIT), themeName);
  });
});

test("two new places stand empty from f66 to f85", () => {
  timingThemes.forEach((themeName) => {
    [66, 76, 85, 86].forEach((frame) => {
      const where = `${themeName} f${frame}`;
      const places = getPlacesFromMarkup(_draw({ frame, themeName }));
      assert.deepEqual(places, { current: 3, extra: 2 }, where);
      _getWaiting({ frame, themeName }).forEach(({ y, isDashed }) => {
        assert.ok(y === WAITING_Y && isDashed, where);
      });
    });
  });
});

test("the waiting tabs move in one by one, each solid on contact", () => {
  const cases = [
    { input: CAPACITY_INPUTS.default, landings: [105, 125] },
    { input: CAPACITY_INPUTS.dense, landings: [99, 112, 125] },
    { input: CAPACITY_INPUTS.freePlace, landings: [105, 125] },
    { input: CAPACITY_INPUTS.narrow, landings: [125] },
  ];
  timingThemes.forEach((themeName) => {
    cases.forEach(({ input, landings }) => {
      getQuarterFrames({ from: 85, to: 126 }).forEach((frame) => {
        const tabs = _getWaiting({ input, frame, themeName });
        const where = `${themeName} ${tabs.length} f${frame}`;
        const numMoving = tabs.filter(({ y }) => {
          return y !== WAITING_Y && y !== SEATED_Y;
        }).length;
        assert.ok(numMoving <= 1, where);
        tabs.forEach(({ x, y, isDashed }, index) => {
          assert.equal(isDashed, frame < landings[index], where);
          assert.equal(y === SEATED_Y, frame >= landings[index], where);
          const place = input.existingResources.length + index;
          assert.equal(x, 90 + 86 * place, where);
        });
      });
    });
  });
});

test("the waiting tabs and their title appear from f12 to f39", () => {
  timingThemes.forEach((themeName) => {
    ["Requested resources", "4", "5"].forEach((label) => {
      _assertFadesIn({ themeName, label, cue: 12, last: 39 });
    });
  });
});

test("the title of the waiting tabs leaves with the last of them", () => {
  timingThemes.forEach((themeName) => {
    [12, 65, 86, 112, 124.75].forEach((frame) => {
      const labels = _getLabels({ frame, themeName });
      assert.ok(
        labels.includes("Requested resources"),
        `${themeName} ${frame}`,
      );
    });
    const labels = _getLabels({ frame: 125, themeName });
    assert.ok(!labels.includes("Requested resources"), themeName);
  });
});

test("the tabs that were there never change", () => {
  timingThemes.forEach((themeName) => {
    const getExisting = (frame: number) => {
      return getTabsFromMarkup(_draw({ frame, themeName })).slice(0, 3);
    };
    const first = getExisting(12);
    [40, 52, 66, 99, 125, 167].forEach((frame) => {
      assert.deepEqual(getExisting(frame), first, `${themeName} f${frame}`);
    });
  });
});

test("keeping the limit moves nothing and seats nobody", () => {
  timingThemes.forEach((themeName) => {
    (["keep", "keepWithNames", "minimum"] as const).forEach((name) => {
      const input = CAPACITY_INPUTS[name];
      _assertFadesIn({
        input,
        themeName,
        label: input.choice.label,
        cue: 40,
        last: 48,
      });
      const kept = _draw({ input, frame: 48, themeName });
      [52, 65, 66, 100, 125, 167].forEach((frame) => {
        const where = `${themeName} ${name} f${frame}`;
        assert.equal(_draw({ input, frame, themeName }), kept, where);
      });
      assert.equal(getPlacesFromMarkup(kept).extra, 0);
      assert.ok(
        _getWaiting({ input, frame: 167, themeName }).every(({ isDashed }) => {
          return isDashed;
        }),
      );
    });
  });
});

test("everything rests from f125", () => {
  timingThemes.forEach((themeName) => {
    [CAPACITY_INPUTS.default, CAPACITY_INPUTS.dense].forEach((input) => {
      assert.equal(
        _draw({ input, frame: 125, themeName }),
        _draw({ input, frame: 167, themeName }),
        themeName,
      );
    });
  });
});

test("the line that shows the growth runs along the base and the edge", () => {
  timingThemes.forEach((themeName) => {
    getQuarterFrames({ from: 38, to: 68 }).forEach((frame) => {
      const markup = _draw({ frame, themeName });
      const line = markup.match(/<path d="([^"]*)"[^>]*data-tray-growth=""/);
      const where = `${themeName} f${frame}`;
      assert.equal(line !== null, frame >= 40, where);
      if (line) {
        const edge = getEdgeFromMarkup(markup);
        assert.equal(line[1], `M80 390 H${edge} V220`, where);
      }
    });
  });
});

test("words stay clear of tabs, places and each other on every frame", () => {
  (["default", "dense", "freePlace", "narrow"] as const).forEach((name) => {
    Array.from({ length: 59 }, (_, step) => {
      return 12 + step * 2;
    }).forEach((frame) => {
      const input = CAPACITY_INPUTS[name];
      const clashes = listCapacityClashes(_draw({ input, frame }));
      assert.deepEqual(clashes, [], `${name} f${frame}`);
    });
  });
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 42, 65, 66, 12, 86, 101, 125, 179, 0, 55, 112];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: CAPACITY_INPUTS.default });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
