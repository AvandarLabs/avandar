import assert from "node:assert/strict";
import test from "node:test";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { mountInDom } from "../../OfflineLedger/__tests__/mountInDom";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { getBarsFromMarkup, getShelfFromMarkup } from "./volumeMarks";
import { VOLUME_INPUTS, volumeStage } from "./volumeStage";
import type { Input } from "../EqualCountUnequalVolume.schema";

const { draw, makeElement, timingThemes } = volumeStage;
type Shot = Readonly<{ input?: Input; frame: number; themeName?: string }>;

const ITEM_BYTES = [100, 200, 300, 500, 800, 900];

function _draw({ input = VOLUME_INPUTS.default, ...shot }: Shot): string {
  return draw({ input, ...shot });
}

function _getLabels(shot: Shot): string[] {
  return getWordsFromMarkup(_draw(shot)).map(({ label }) => {
    return label;
  });
}

function _getLength(bytes: number): number {
  return (bytes / 2400) * 460;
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
    .filter((word) => {
      return word.label === label;
    })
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
    return listWordOpacities(_draw({ ...shot, frame })).find((word) => {
      return word.label === label;
    })?.opacity;
  };
  const where = `${shot.themeName} ${label}`;
  assert.equal(getOpacity(cue - 0.25), undefined, `${where} is early`);
  assert.ok(getOpacity(cue)! > 0, `${where} is late`);
  assert.ok(getOpacity(last)! >= 0.9, `${where} is slow`);
}

/** The pieces of the total of a shelf. */
function _getPieces({ groupId, ...shot }: Shot & { groupId: string }) {
  const markup = getShelfFromMarkup({ markup: _draw(shot), groupId });
  return getBarsFromMarkup({ markup, name: "data-total-piece" });
}

test("both counts read 3 before any size is told", () => {
  timingThemes.forEach((themeName) => {
    [12, 14, 30, 45, 45.75].forEach((frame) => {
      const markup = _draw({ frame, themeName });
      const where = `${themeName} f${frame}`;
      const labels = getWordsFromMarkup(markup).map(({ label }) => {
        return label;
      });
      const numCounts = labels.filter((label) => {
        return label === "3";
      }).length;
      assert.equal(numCounts, 2, where);
      ["100 B", "900 B", "600 B", "2200 B", "Collection total"].forEach(
        (label) => {
          assert.ok(!labels.includes(label), `${where} ${label}`);
        },
      );
      const strips = getBarsFromMarkup({ markup, name: "data-byte-strip" });
      assert.ok(
        strips.every(({ width }) => {
          return width === 0;
        }),
        where,
      );
    });
  });
});

test("the sizes of all items grow on one scale from f46 to f87", () => {
  timingThemes.forEach((themeName) => {
    _assertComesWhole({ themeName, label: "900 B", cue: 46 });
    const getWidths = (frame: number) => {
      const markup = _draw({ frame, themeName });
      return getBarsFromMarkup({ markup, name: "data-byte-strip" }).map(
        ({ width }) => {
          return width;
        },
      );
    };
    assert.ok(Math.min(...getWidths(46)) > 0, themeName);
    [55, 87, 120].forEach((frame) => {
      const widths = getWidths(frame);
      const scale = widths[5] / 900;
      ITEM_BYTES.forEach((bytes, index) => {
        assert.ok(Math.abs(widths[index] - bytes * scale) < 1e-6, themeName);
      });
    });
    assert.ok(getWidths(86.75)[5] < _getLength(900), themeName);
    assert.ok(Math.abs(getWidths(87)[5] - _getLength(900)) < 1e-6, themeName);
  });
});

test("the pieces are laid end to end, one item after another", () => {
  timingThemes.forEach((themeName) => {
    ["g-a", "g-b"].forEach((groupId, group) => {
      const where = `${themeName} ${groupId}`;
      assert.deepEqual(_getPieces({ groupId, frame: 88, themeName }), []);
      const numPieces = [93, 98, 104, 109, 115, 120].map((frame) => {
        return _getPieces({ groupId, frame, themeName }).length;
      });
      assert.deepEqual(numPieces, [1, 1, 2, 2, 3, 3], where);
      const lengths = ITEM_BYTES.slice(group * 3, group * 3 + 3);
      const pieces = _getPieces({ groupId, frame: 120, themeName });
      lengths.reduce((sum, bytes, index) => {
        const { left, right } = pieces[index];
        assert.ok(left - 440 - _getLength(sum) >= -1e-6, where);
        assert.ok(left - 440 - _getLength(sum) <= 2 + 1e-6, where);
        assert.ok(Math.abs(right - 440 - _getLength(sum + bytes)) < 1e-6);
        return sum + bytes;
      }, 0);
      getQuarterFrames({ from: 88, to: 121 }).reduce((before, frame) => {
        const drawn = _getPieces({ groupId, frame, themeName });
        const end = drawn.at(-1)?.right ?? 440;
        assert.ok(end >= before - 1e-6, `${where} f${frame}`);
        return end;
      }, 440);
    });
  });
});

test("the totals are told whole at f121 at the ends of their bars", () => {
  timingThemes.forEach((themeName) => {
    _assertFadesIn({
      themeName,
      label: "Collection total",
      cue: 88,
      last: 98,
    });
    ["600 B", "2200 B"].forEach((label, group) => {
      _assertComesWhole({ themeName, label, cue: 121 });
      const markup = _draw({ frame: 121, themeName });
      const word = getWordsFromMarkup(markup).find((other) => {
        return other.label === label;
      })!;
      const end = 440 + _getLength([600, 2200][group]);
      const gap = word.left - end;
      assert.ok(gap > 2 && gap < 20, `${themeName} ${label} ${gap}`);
    });
  });
});

test("an item without bytes keeps its tab and gets no ink", () => {
  const input = VOLUME_INPUTS.changed;
  const markup = _draw({ input, frame: 150 });
  assert.match(markup, /data-count-tab="a-1"/);
  const pieces = _getPieces({ input, groupId: "g-a", frame: 150 });
  assert.equal(pieces.length, 2);
  assert.equal(pieces[0].left, 440);
  const labels = _getLabels({ input, frame: 150 });
  ["0.49 KiB", "2.15 KiB"].forEach((label) => {
    assert.ok(labels.includes(label), label);
  });
});

test("a total of zero has no bar and a readable number", () => {
  timingThemes.forEach((themeName) => {
    const input = { ...VOLUME_INPUTS.dense, showItemSizes: false };
    const [, { id: groupId }] = input.groups;
    assert.deepEqual(_getPieces({ input, groupId, frame: 150, themeName }), []);
    _assertComesWhole({ input, themeName, label: "0.00 MiB", cue: 121 });
  });
});

test("the choice of guides and sizes changes nothing else", () => {
  const getBars = (input: Input) => {
    const markup = _draw({ input, frame: 150 });
    return ["data-byte-strip", "data-total-piece"].map((name) => {
      return getBarsFromMarkup({ markup, name });
    });
  };
  assert.deepEqual(
    getBars(VOLUME_INPUTS.noGuides),
    getBars(VOLUME_INPUTS.default),
  );
  assert.deepEqual(
    getBars(VOLUME_INPUTS.noSizes),
    getBars(VOLUME_INPUTS.default),
  );
  const guides = _draw({ input: VOLUME_INPUTS.noGuides, frame: 150 });
  assert.doesNotMatch(guides, /data-count-guide/);
  const labels = _getLabels({ input: VOLUME_INPUTS.noSizes, frame: 150 });
  assert.ok(!labels.includes("900 B") && labels.includes("2200 B"));
});

test("everything rests from f121", () => {
  timingThemes.forEach((themeName) => {
    [VOLUME_INPUTS.default, VOLUME_INPUTS.dense].forEach((input) => {
      assert.equal(
        _draw({ input, frame: 121, themeName }),
        _draw({ input, frame: 167, themeName }),
        themeName,
      );
    });
  });
});

test("words stay clear of bars, tabs and each other on every frame", () => {
  (["default", "dense", "full"] as const).forEach((name) => {
    Array.from({ length: 58 }, (_, step) => {
      return 12 + step * 2;
    }).forEach((frame) => {
      const markup = _draw({ input: VOLUME_INPUTS[name], frame });
      const clashes = listWordClashes({
        markup,
        isMark: ({ data }) => {
          return (
            data["data-byte-strip"] !== undefined ||
            data["data-total-piece"] !== undefined
          );
        },
      });
      assert.deepEqual(clashes, [], `${name} f${frame}`);
    });
  });
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 46, 87, 88, 12, 98, 104, 121, 179, 0, 60, 120];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: VOLUME_INPUTS.default });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
