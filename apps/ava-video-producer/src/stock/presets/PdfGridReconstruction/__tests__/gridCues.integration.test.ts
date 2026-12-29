import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getUnion } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { METADATA } from "../PdfGridReconstruction.metadata";
import {
  getRowFrame,
  getTableTexts,
  getTexts,
  GRID_INPUTS,
  GRID_NAMES,
  gridStage,
  TABLE_SIDE,
} from "./gridStage";
import type { Shot } from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import type { Input } from "../PdfGridReconstruction.schema";

const { drawShot, getMarkedInk, getMarkedBox, timingThemes } = gridStage;
const SIGNALS = ["ruling-lines", "tagged-cells", "whitespace"] as const;

/** How far the evidence has been traced, by the kind of division. */
function _getTraced(shot: Readonly<Shot<Input>>) {
  const getSize = (value: string): number => {
    return getMarkedInk({ ...shot, name: "data-trace", value }).reduce(
      (sum, { left, top, right, bottom }) => {
        return sum + (right - left) + (bottom - top);
      },
      0,
    );
  };
  return { columns: getSize("columns"), rows: getSize("rows") };
}

test("the page is bare before f12, and its words and evidence are read by f30", () => {
  GRID_NAMES.forEach((name) => {
    const input = GRID_INPUTS[name];
    [0, 6, 11.75].forEach((frame) => {
      const shot = { frame, input };
      assert.deepEqual(getTexts(shot), [], `${name} f${frame}`);
      assert.deepEqual(getMarkedInk({ ...shot, name: "data-evidence" }), []);
      assert.ok(getMarkedInk({ ...shot, name: "data-source-page" }).length > 0);
    });
    timingThemes.forEach((themeName) => {
      const shot = { frame: 30, input, themeName };
      const texts = getTexts(shot);
      input.grid.columnLabels.forEach((label) => {
        const seen = texts.find(propEq("label", label));
        assert.ok(seen && seen.opacity >= 0.9, `${name} ${themeName} ${label}`);
      });
      texts.forEach(({ opacity }) => {
        assert.ok(opacity >= 0.9, `${name} ${themeName}`);
      });
      const evidence = getMarkedInk({ ...shot, name: "data-evidence" });
      assert.ok(evidence.length > 0, `${name} ${themeName}`);
      assert.deepEqual(_getTraced(shot), { columns: 0, rows: 0 });
    });
  });
});

test("the page shows only the evidence of the chosen kind", () => {
  [30, 69, 150].forEach((frame) => {
    const getPageInk = (signal: Input["signal"]) => {
      return getMarkedInk({
        frame,
        input: { ...GRID_INPUTS.default, signal },
        name: "data-evidence",
      });
    };
    const [ruled, tagged, open] = SIGNALS.map(getPageInk);
    const getLongest = (ink: typeof ruled): number => {
      return Math.max(
        ...ink.map(({ left, top, right, bottom }) => {
          return Math.max(right - left, bottom - top);
        }),
      );
    };
    assert.ok(getLongest(ruled) >= 200, `f${frame}`);
    assert.ok(getLongest(tagged) <= 20, `f${frame} corners, not outlines`);
    assert.ok(open.length > 0, `f${frame}`);
    open.forEach(({ left, top, right, bottom }) => {
      assert.ok(
        Math.min(right - left, bottom - top) >= 6,
        `f${frame} a lane is not a line`,
      );
    });
  });
  // The words themselves bring no borders of cells along.
  assert.deepEqual(
    getMarkedInk({ frame: 150, name: "data-grid-region", value: "source" }),
    [],
  );
  SIGNALS.forEach((signal) => {
    const markup = drawShot({
      frame: 69,
      input: { ...GRID_INPUTS.default, signal },
    });
    assert.equal(/data-ruling-line/u.test(markup), signal === SIGNALS[0]);
    assert.equal(/data-tagged-outline/u.test(markup), signal === SIGNALS[1]);
    assert.equal(
      /data-whitespace-corridor/u.test(markup),
      signal === SIGNALS[2],
    );
    assert.equal(/Inferred layout/u.test(markup), signal === SIGNALS[2]);
  });
});

test("the columns are traced first, then the rows, and all of it by f68", () => {
  SIGNALS.forEach((signal) => {
    const input = { ...GRID_INPUTS.full, signal };
    timingThemes.forEach((themeName) => {
      const at = (frame: number) => {
        return _getTraced({ frame, input, themeName });
      };
      const where = `${signal} ${themeName}`;
      const done = at(68);
      assert.deepEqual(at(30.75), { columns: 0, rows: 0 }, where);
      assert.ok(at(31).columns > 0, where);
      assert.ok(at(49).columns >= done.columns - 0.01, where);
      assert.equal(at(49.75).rows, 0, where);
      assert.ok(at(50).rows > 0, where);
      assert.deepEqual(at(105), done, where);
    });
    const sizes = getQuarterFrames({ from: 31, to: 68 }).map((frame) => {
      const { columns, rows } = _getTraced({ frame, input });
      return columns + rows;
    });
    sizes.slice(1).forEach((size, index) => {
      assert.ok(size >= sizes[index] - 0.01, `${signal} is never taken back`);
    });
  });
});

test("the traced evidence holds while the side of the table is empty", () => {
  GRID_NAMES.forEach((name) => {
    const input = GRID_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const held = drawShot({ frame: 69, input, themeName });
      [83, 96, 105, 105.75].forEach((frame) => {
        const shot = { frame, input, themeName };
        assert.equal(drawShot(shot), held, `${name} ${themeName} f${frame}`);
      });
      const shot = { frame: 69, input, themeName };
      assert.ok(
        getMarkedInk({ ...shot, name: "data-trace" }).every(({ opacity }) => {
          return opacity > 0;
        }),
      );
      assert.doesNotMatch(held, /data-result|data-source-link/u);
      getTexts(shot).forEach(({ left, right, label, top }) => {
        const isHeading = top < 125;
        assert.ok(isHeading || left < TABLE_SIDE, label);
        assert.ok(isHeading || right < TABLE_SIDE, label);
      });
    });
  });
});

/** Fails where a row is early, late, faint or out of its place. */
function _assertRowArrives({
  rowIndex,
  where,
  ...shot
}: Omit<Shot<Input>, "frame"> &
  Readonly<{ input: Input; rowIndex: number; where: string }>): void {
  const row = shot.input.grid.rows[rowIndex];
  const cue = getRowFrame(rowIndex);
  const getCells = (frame: number) => {
    return row.map((_, columnIndex) => {
      const value = `${rowIndex}:${columnIndex}`;
      return getMarkedBox({ ...shot, frame, name: "data-result-cell", value });
    });
  };
  assert.deepEqual(new Set(getCells(cue - 0.25)), new Set([undefined]), where);
  assert.ok(getCells(cue).every(Boolean), where);
  assert.deepEqual(getCells(150), getCells(cue), `${where} stays put`);
  const top = 290 + 64 * rowIndex;
  const [before, now] = [cue - 0.25, cue].map((frame) => {
    return getTableTexts({ ...shot, frame });
  });
  before.forEach(({ bottom }) => {
    assert.ok(bottom < top + 1, where);
  });
  now.forEach(({ opacity }) => {
    assert.ok(opacity >= 0.9, where);
  });
  const filled = row.filter((value) => {
    return value.trim() !== "";
  });
  const added = now.filter((text) => {
    return text.top >= top;
  });
  assert.ok(added.length >= filled.length, where);
}

GRID_NAMES.forEach((name) => {
  test(`the head is there at f106 and a row every nine frames: ${name}`, () => {
    const input = GRID_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const shot = { input, themeName };
      const head = getTableTexts({ ...shot, frame: 106 });
      assert.equal(head.length, input.grid.columnLabels.length, themeName);
      const texts = getTexts({ ...shot, frame: 106 });
      texts.forEach(({ opacity }) => {
        assert.ok(opacity >= 0.9, themeName);
      });
      const title = texts.find(({ label, left }) => {
        return label === input.copy.result && left > TABLE_SIDE;
      });
      assert.ok(title, themeName);
      input.grid.rows.forEach((_, rowIndex) => {
        const where = `${themeName} row ${rowIndex}`;
        _assertRowArrives({ ...shot, rowIndex, where });
      });
    });
  });
});

test("a row of the page and its row of the table answer each other", () => {
  const input = GRID_INPUTS.full;
  const getAnswers = (frame: number): string[] => {
    return [
      ...drawShot({ frame, input }).matchAll(/data-row-answer="([^"]*)"/gu),
    ].map(([, id]) => {
      return id;
    });
  };
  assert.deepEqual(getAnswers(105.75), []);
  assert.deepEqual(getAnswers(106), ["source:head", "result:head"]);
  [0, 1, 2, 3].forEach((rowIndex) => {
    const answers = getAnswers(getRowFrame(rowIndex));
    ["source", "result"].forEach((side) => {
      const id = `${side}:${rowIndex}`;
      assert.ok(answers.includes(id), id);
      const box = getMarkedBox({
        frame: getRowFrame(rowIndex),
        input,
        name: "data-row-answer",
        value: id,
      })!;
      assert.ok(Math.abs(box.top - (290 + 64 * rowIndex)) <= 2);
      assert.ok(Math.abs(box.bottom - (354 + 64 * rowIndex)) <= 2);
    });
  });
  assert.deepEqual(getAnswers(139), []);
});

test("everything rests from f139 until the loop fade", () => {
  timingThemes.forEach((themeName) => {
    (["default", "full", "dense"] as const).forEach((name) => {
      const input = GRID_INPUTS[name];
      const settled = drawShot({ frame: 139, input, themeName });
      [140, 150, 160, 167].forEach((frame) => {
        assert.equal(drawShot({ frame, input, themeName }), settled, themeName);
      });
    });
  });
});

test("a line joins the head and every row, each on its own cue", () => {
  const input = GRID_INPUTS.full;
  const getLinks = ({
    frame,
    themeName,
  }: Readonly<{ frame: number; themeName: string }>): string[] => {
    const shot = { frame, input, themeName };
    return ["head", "0", "1", "2", "3"].filter((value) => {
      return getMarkedInk({ ...shot, name: "data-source-link", value }).length;
    });
  };
  timingThemes.forEach((themeName) => {
    assert.deepEqual(getLinks({ frame: 105.75, themeName }), [], themeName);
    assert.deepEqual(getLinks({ frame: 106, themeName }), ["head"], themeName);
    [0, 1, 2, 3].forEach((rowIndex) => {
      const frame = getRowFrame(rowIndex);
      const count = (at: number): number => {
        return getLinks({ frame: at, themeName }).length;
      };
      assert.equal(count(frame - 0.25), rowIndex + 1, themeName);
      assert.equal(count(frame), rowIndex + 2, themeName);
    });
  });
  ["head", "0", "3"].forEach((value) => {
    const { left, right, top, bottom } = getUnion(
      getMarkedInk({ frame: 150, input, name: "data-source-link", value }),
    )!;
    assert.ok(left >= 450 && left <= 466, value);
    assert.ok(right >= 504 && right <= 510, value);
    const middle = value === "head" ? 250 : 322 + 64 * Number(value);
    assert.ok(Math.abs((top + bottom) / 2 - middle) <= 1, value);
  });
});

test("without links only the lines between page and table are gone", () => {
  SIGNALS.forEach((signal) => {
    [69, 106, 120, 150].forEach((frame) => {
      const input = { ...GRID_INPUTS.full, signal };
      const without = { ...input, showSourceLinks: false };
      const removeLinks = (markup: string): string => {
        return markup.replace(
          /<g data-source-links="true">.*?(?=<g opacity="1"><g data-[rtw])/u,
          "",
        );
      };
      const linked = drawShot({ frame, input });
      assert.equal(/data-source-links/u.test(linked), frame >= 106);
      assert.equal(removeLinks(linked), drawShot({ frame, input: without }));
    });
  });
});

test("the same words give the same table from any evidence", () => {
  const tables = SIGNALS.map((signal) => {
    const input = { ...GRID_INPUTS.full, signal };
    return getTableTexts({ frame: 150, input });
  });
  assert.ok(tables[0].length > 8);
  assert.deepEqual(tables[1], tables[0]);
  assert.deepEqual(tables[2], tables[0]);
});

test("any order of frames in one mounted picture gives the same picture", async (context) => {
  const tree = mountInDom(context);
  const frames = [0, 12, 30, 40, 55, 69, 106, 107, 112, 125, 134, 139, 150];
  const order = [...frames, ...[...frames].reverse(), 179, 42.5, 116.75, 36];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = gridStage.makeElement({ frame, input: GRID_INPUTS.full });
    assert.equal(
      await tree.draw(element),
      await tree.drawFresh(element),
      `f${frame}`,
    );
  }, Promise.resolve());
});

test("the described beats follow each other and name the real cues", () => {
  const beats = METADATA.motionBeats;
  beats.slice(1).forEach(({ startFrame }, index) => {
    assert.equal(startFrame, beats[index].endFrame + 1);
  });
  assert.deepEqual(
    beats.map(({ startFrame }) => {
      return startFrame;
    }),
    [12, 31, 69, 106, 140],
  );
});

test("the parts of the setup are in the picture before anybody sees them", () => {
  GRID_NAMES.forEach((name) => {
    const input = GRID_INPUTS[name];
    const [early, cue] = [0, 12].map((frame) => {
      const markup = gridStage.drawShot({ frame, input });
      return markup.match(/<(?:path|circle|rect|line|text)\b/gu) ?? [];
    });
    assert.ok(early.length > 3, name);
    assert.equal(early.length, cue.length, name);
  });
});
