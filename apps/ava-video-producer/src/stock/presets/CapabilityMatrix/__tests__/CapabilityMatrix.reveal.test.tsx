import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import {
  getQuarterFrames,
  makeStockElement,
} from "../../../graphics-data/DataPipeline/__tests__/stockDrawing";
import { mountInDom } from "../../../graphics-data/SourceMerge/__tests__/mountInDom";
import {
  getRowOpacities,
  MATRIX_INPUTS,
  readMatrix,
  REORDERED_INPUT,
} from "./matrixDrawing";

test("rows appear whole, one after another, in equal parts of f36 to f105", () => {
  MATRIX_INPUTS.forEach(([name, input]) => {
    const numRows = input.capabilities.length;
    assert.ok(
      getRowOpacities(readMatrix({ frame: 35.75, input })).every(_isBare),
    );
    input.capabilities.forEach((row, index) => {
      const cue = 36 + (index * 70) / numRows;
      const before = getRowOpacities(readMatrix({ frame: cue - 0.25, input }));
      const at = readMatrix({ frame: cue, input });
      const label = `${name} ${row.id}`;
      assert.equal(before[index], 0, `${label}: bare before its cue`);
      before.slice(0, index).forEach((opacity) => {
        assert.equal(opacity, 1, `${label}: earlier rows are complete`);
      });
      assert.ok(getRowOpacities(at)[index] > 0, `${label}: on its cue`);
      const group = at.all(`[data-capability="${row.id}"]`)[0];
      assert.equal(
        group.querySelectorAll("[data-cell]").length,
        input.options.length,
      );
      // Nothing inside a row has a clock of its own.
      group.querySelectorAll("[data-cell]").forEach((cell) => {
        assert.equal(at.opacity(cell), getRowOpacities(at)[index]);
      });
    });
    assert.ok(
      getRowOpacities(readMatrix({ frame: 106, input })).every(_isWhole),
    );
  });
});

function _isBare(opacity: number): boolean {
  return opacity === 0;
}

function _isWhole(opacity: number): boolean {
  return opacity === 1;
}

test("the tick lands on each row as it appears and is gone for the focus", () => {
  MATRIX_INPUTS.forEach(([name, input]) => {
    const getTick = (frame: number) => {
      const drawing = readMatrix({ frame, input });
      const tick = drawing.all("[data-capability-tick]")[0];
      return tick && { ink: drawing.ink(tick)! };
    };
    assert.equal(getTick(35.75), undefined, name);
    assert.equal(getTick(106), undefined, name);
    input.capabilities.forEach((row, index) => {
      const cue = 36 + (index * 70) / input.capabilities.length;
      const { ink } = getTick(cue)!;
      const middle = 209 + index * 66;
      assert.ok(Math.abs((ink.top + ink.bottom) / 2 - middle) < 0.01, row.id);
      const rested = getTick(cue + 4)!.ink;
      assert.deepEqual(rested, ink, `${name} ${row.id}: rests`);
    });
  });
});

test("only the authored focus is framed, whole from its first frame", () => {
  MATRIX_INPUTS.forEach(([name, input]) => {
    const { kind, id } = input.focus;
    const getFrame = (frame: number) => {
      const drawing = readMatrix({ frame, input });
      const frames = drawing.all("[data-focus]");
      assert.ok(frames.length <= 1);
      return frames.map((box) => {
        return {
          name: box.getAttribute("data-focus"),
          ink: drawing.ink(box),
          opacity: drawing.opacity(box),
        };
      })[0];
    };
    if (kind === "none") {
      assert.equal(getFrame(150), undefined, name);
      return;
    }
    assert.equal(getFrame(105.75).opacity, 0, name);
    const first = getFrame(106);
    const settled = getFrame(128);
    assert.ok(first.opacity > 0, name);
    assert.equal(settled.opacity, 1, name);
    assert.equal(settled.name, `${kind}:${id}`);
    assert.deepEqual(first.ink, settled.ink, `${name}: never grows`);
  });
});

test("fifteen reordered cells stand under their own option", () => {
  const drawing = readMatrix({ frame: 150, input: REORDERED_INPUT });
  const width = 606 / 3;
  REORDERED_INPUT.capabilities.forEach((row) => {
    REORDERED_INPUT.options.forEach((option, column) => {
      const cell = drawing.all(`[data-cell="${row.id}:${option.id}"]`)[0];
      const authored = row.cells.find(propEq("optionId", option.id))!;
      assert.equal(cell.getAttribute("data-state"), authored.state);
      assert.equal(
        cell.getAttribute("aria-label"),
        REORDERED_INPUT.stateLabels[authored.state],
      );
      const [glyph] = Array.from(cell.querySelectorAll("[data-state-glyph]"));
      assert.equal(glyph.getAttribute("data-state-glyph"), authored.state);
      const ink = drawing.ink(glyph)!;
      assert.ok(ink.left > 302 + column * width);
      assert.ok(ink.right < 302 + (column + 1) * width);
    });
  });
  const focus = drawing.ink(drawing.all("[data-focus]")[0])!;
  assert.ok(Math.abs((focus.left + focus.right) / 2 - (302 + 2.5 * width)) < 1);
});

test("the key is there to read well before the first state", () => {
  const getKeyOpacity = (frame: number) => {
    const drawing = readMatrix({ frame });
    return drawing.opacity(drawing.all("[data-capability-key]")[0]);
  };
  assert.equal(getKeyOpacity(19.75), 0);
  assert.ok(getKeyOpacity(20) > 0);
  assert.ok(getKeyOpacity(28) > 0.8);
});

test("without notes the key still names every mark, the dash included", () => {
  const input = MATRIX_INPUTS.at(-1)![1];
  const drawing = readMatrix({ frame: 35, input });
  const [key] = drawing.all("[data-capability-key]");
  assert.equal(drawing.opacity(key), 1);
  const entries = Array.from(key.querySelectorAll("[data-state-glyph]")).map(
    (glyph) => {
      return [
        glyph.getAttribute("data-state-glyph"),
        glyph.parentElement!.querySelector("text")!.textContent,
      ];
    },
  );
  assert.deepEqual(entries, [
    ["included", "Included"],
    ["absent", "Absent"],
    ["conditional", "Conditional"],
    ["unknown", "Unknown"],
  ]);
  const held = readMatrix({ frame: 150, input });
  assert.equal(held.all("[data-cell] text").length, 0);
  assert.equal(held.all("[data-cell]").length, 15);
  assert.doesNotMatch(held.markup, /By request/u);
});

test("the tick never turns back between rows", () => {
  const tops = getQuarterFrames(76, 92).map((frame) => {
    const drawing = readMatrix({ frame, input: REORDERED_INPUT });
    return drawing.ink(drawing.all("[data-capability-tick]")[0])!.top;
  });
  tops.slice(1).forEach((top, index) => {
    assert.ok(top >= tops[index]);
  });
});

test("seeking one mounted table draws what a fresh one draws", async (context) => {
  const tree = mountInDom(context);
  const frames = [0, 14, 35, 36, 55, 60, 83, 104, 106, 110, 128, 150, 179];
  const shuffled = [110, 14, 150, 36, 0, 104, 179, 60, 35, 83, 128, 55, 106];
  for (const frame of [...frames, ...[...frames].reverse(), ...shuffled]) {
    const element = makeStockElement({
      request: { preset: "capability-matrix" },
      frame,
    });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }
});
