import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import {
  getUnion,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawSpine,
  getPlacesFromWords,
  getSpineInk,
  getSpineWords,
  SPINE_INPUTS,
  spineStage,
  type SpineShot,
} from "./spineStage";

const { timingThemes, themeNames, makeElement } = spineStage;

/** The upper edge of the first row, and from one row to the next. */
const ROWS = { top: 120, pitch: 100, height: 84 };

function _getCopy({ id, ...shot }: Readonly<SpineShot & { id: string }>) {
  return getUnion(
    getSpineInk({ ...shot, name: "data-spine-contribution", value: id }),
  );
}

function _getSum({ id, ...shot }: Readonly<SpineShot & { id: string }>) {
  return getUnion(getSpineInk({ ...shot, name: "data-spine-sum", value: id }));
}

/** The number that is painted on the sum of a row, or none before it is. */
function _getSumLabel({
  id,
  ...shot
}: Readonly<SpineShot & { id: string }>): string | undefined {
  const [, sum] = drawSpine(shot).split(`data-spine-sum="${id}"`);
  return sum?.match(/aria-label="([^"]*)"/)?.[1];
}

function _assertInRow({
  box,
  rowIndex,
  where,
}: {
  box: Box;
  rowIndex: number;
  where: string;
}): void {
  const top = ROWS.top + rowIndex * ROWS.pitch;
  assert.ok(box.top >= top && box.bottom <= top + ROWS.height, where);
}

function _listReadable(shot: Readonly<SpineShot>): string[] {
  return getDrawnStockPaintFromMarkup(drawSpine(shot))
    .texts.filter(({ lines }) => {
      return lines.every(({ opacity = 1, fillOpacity = 1 }) => {
        return opacity * fillOpacity >= 0.9;
      });
    })
    .map(({ label }) => {
      return label;
    });
}

test("rows and records stand still from f12 on, with every digit in place", () => {
  const listRecords = (shot: Readonly<SpineShot>) => {
    const { observations } = SPINE_INPUTS.default;
    return getPlacesFromWords(getSpineWords(shot)).filter(({ label, left }) => {
      return (
        left < 280 &&
        observations.some(({ id, value }) => {
          return [id, String(value)].includes(label);
        })
      );
    });
  };
  timingThemes.forEach((themeName) => {
    const getRows = (frame: number) => {
      return getUnion(
        getSpineInk({ frame, themeName, name: "data-spine-body" }),
      );
    };
    const records = listRecords({ frame: 12, themeName });
    assert.equal(records.length, 6, themeName);
    getQuarterFrames({ from: 30, to: 146 }).forEach((frame) => {
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listRecords({ frame, themeName }), records, where);
      assert.deepEqual(getRows(frame), getRows(12), where);
    });
  });
});

test("copies set out on f33 beside their record and hold in their row f63 to f75", () => {
  const places = { o1: 0, o2: 0, o3: 1 };
  timingThemes.forEach((themeName) => {
    Object.entries(places).forEach(([id, rowIndex], index) => {
      const shot = { id, themeName };
      const where = `${themeName} ${id}`;
      assert.equal(_getCopy({ ...shot, frame: 32.75 }), undefined, where);
      const start = _getCopy({ ...shot, frame: 33 });
      assert.ok(start && start.left > 280, where);
      const middle = (start.top + start.bottom) / 2;
      assert.ok(Math.abs(middle - (131 + index * 60)) < 4, where);
      const held = _getCopy({ ...shot, frame: 63 });
      assert.ok(held, where);
      _assertInRow({ box: held, rowIndex, where });
      assert.ok(held.right > 445 && held.right < 456, where);
      assert.deepEqual(_getCopy({ ...shot, frame: 75 }), held, where);
    });
    const labels = _listReadable({ frame: 63, themeName });
    ["2", "3", "4"].forEach((label) => {
      const count = labels.filter((candidate) => {
        return candidate === label;
      }).length;
      assert.equal(count, 2, `${themeName} ${label}`);
    });
  });
});

test("the copies of a row become its sum on f96 without covering each other", () => {
  timingThemes.forEach((themeName) => {
    ["a", "b"].forEach((id) => {
      assert.equal(_getSum({ id, themeName, frame: 95.75 }), undefined);
    });
    assert.equal(_getSumLabel({ id: "a", themeName, frame: 96 }), "5");
    assert.equal(_getSumLabel({ id: "b", themeName, frame: 96 }), "4");
    ["o1", "o2", "o3"].forEach((id) => {
      assert.ok(_getCopy({ id, themeName, frame: 95.75 }), themeName);
      assert.equal(_getCopy({ id, themeName, frame: 96 }), undefined);
    });
    const held = _getSum({ id: "a", themeName, frame: 96 });
    assert.deepEqual(_getSum({ id: "a", themeName, frame: 112.75 }), held);
  });
});

test("a sum goes along its own row from f113 and is in its cell by f134", () => {
  timingThemes.forEach((themeName) => {
    ["a", "b"].forEach((id, rowIndex) => {
      const getBox = (frame: number): Box => {
        const box = _getSum({ id, themeName, frame });
        assert.ok(box, `${themeName} ${id} f${frame}`);
        return box;
      };
      assert.notDeepEqual(getBox(113), getBox(112.75), themeName);
      getQuarterFrames({ from: 96, to: 146 }).forEach((frame) => {
        const where = `${themeName} ${id} f${frame}`;
        _assertInRow({ box: getBox(frame), rowIndex, where });
        assert.equal(getBox(frame).top, getBox(96).top, where);
      });
      assert.ok(getBox(134).left > 675 && getBox(134).left < 690, themeName);
      assert.deepEqual(getBox(134), getBox(167), themeName);
    });
  });
});

test("four or more records count up a running sum, one record at a time", () => {
  const inputs = {
    sevenInOne: { id: "b", sums: [12, 12, 52, 57.5, 157.5, 164.5, 167.5] },
    mixed: { id: "b", sums: [10, 30, 60, 100] },
  };
  timingThemes.forEach((themeName) => {
    Object.entries(inputs).forEach(([name, { id, sums }]) => {
      const input = SPINE_INPUTS[name as keyof typeof inputs];
      const shot = { input, themeName, id };
      const where = `${themeName} ${name}`;
      assert.equal(_getSumLabel({ ...shot, frame: 37.75 }), undefined, where);
      sums.forEach((sum, index) => {
        const cue = 38 + 10 * index;
        [cue, cue + 9.75].forEach((frame) => {
          const label = _getSumLabel({ ...shot, frame });
          assert.equal(label, String(sum), `${where} f${frame}`);
        });
      });
      const last = String(sums[sums.length - 1]);
      assert.equal(_getSumLabel({ ...shot, frame: 150 }), last, where);
    });
  });
});

test("each record lights exactly once, when its value counts", () => {
  const listLit = (shot: Readonly<SpineShot>): string[] => {
    return [
      ...drawSpine(shot).matchAll(
        /data-observation-row="([^"]*)" data-lit="true"/g,
      ),
    ].map(([, id]) => {
      return id;
    });
  };
  const input = SPINE_INPUTS.sevenInOne;
  input.observations.forEach(({ id }, index) => {
    const cue = 38 + 10 * index;
    assert.ok(!listLit({ input, frame: cue - 0.25 }).includes(id));
    assert.deepEqual(listLit({ input, frame: cue }), [id]);
    assert.deepEqual(listLit({ input, frame: cue + 9.75 }), [id]);
  });
  assert.deepEqual(listLit({ input, frame: 108 }), []);
  assert.deepEqual(listLit({ frame: 32.75 }), []);
  assert.deepEqual(listLit({ frame: 33 }), ["o1", "o2", "o3"]);
  assert.deepEqual(listLit({ frame: 63 }), []);
});

test("the word for nothing recorded comes whole after the sums have landed", () => {
  const { missingLabel } = SPINE_INPUTS.default.field;
  timingThemes.forEach((themeName) => {
    [12, 75, 112, 134.75].forEach((frame) => {
      const words = getSpineWords({ frame, themeName });
      assert.ok(
        !words.some(({ label }) => {
          return label === missingLabel;
        }),
        `${themeName} f${frame}`,
      );
    });
    const labels = _listReadable({ frame: 135, themeName });
    assert.ok(labels.includes(missingLabel), themeName);
    assert.ok(labels.includes("5") && labels.includes("4"), themeName);
    assert.ok(_listReadable({ frame: 145, themeName }).includes("After"));
  });
});

test("nothing changes from f145 on, so a film may stop at f150", () => {
  themeNames.forEach((themeName) => {
    const settled = drawSpine({ frame: 145, themeName });
    assert.equal(drawSpine({ frame: 150, themeName }), settled, themeName);
    assert.equal(drawSpine({ frame: 167, themeName }), settled, themeName);
    assert.doesNotMatch(settled, / opacity="0?\.\d+"/, themeName);
  });
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 44, 118, 70, 93, 12, 134, 85, 35, 179, 0, 111];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: SPINE_INPUTS.mixed });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
