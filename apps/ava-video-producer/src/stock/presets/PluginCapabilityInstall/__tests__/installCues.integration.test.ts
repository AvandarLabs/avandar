import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { toRgba } from "@mantine/core";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getPaintedInkFromMarkup,
  getUnion,
  isInside,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { INSTALL_INPUTS, installStage } from "./installStage";
import type { Input } from "../PluginCapabilityInstall.schema";

const { draw, makeElement, timingThemes } = installStage;
type Shot = { input?: Input; frame: number; themeName?: string };

function _draw({
  input = INSTALL_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
}

/** How well each copy of a label can be read, one entry for each copy. */
function _getOpacities({
  label,
  ...shot
}: Readonly<Shot & { label: string }>): number[] {
  return listWordOpacities(_draw(shot))
    .filter(propEq("label", label))
    .map(({ opacity }) => {
      return opacity;
    });
}

/** The painted box of everything that carries one kind of mark. */
function _getMarked({
  mark,
  markup,
}: Readonly<{ mark: string; markup: string }>): Box | undefined {
  return getUnion(
    getPaintedInkFromMarkup(markup).filter(({ data }) => {
      return data[mark] !== undefined;
    }),
  );
}

/** The numbers painted at the end of the tracks, from top to bottom. */
function _getCounts(markup: string): number[] {
  return getWordsFromMarkup(markup)
    .filter(({ label, left }) => {
      return /^\d$/.test(label) && left > 700;
    })
    .sort((one, other) => {
      return one.top - other.top;
    })
    .map(({ label }) => {
      return Number(label);
    });
}

/** The records whose segment is painted, in order of their rows. */
function _getSegments(markup: string): string[] {
  const records = getPaintedInkFromMarkup(markup).flatMap(({ data }) => {
    const record = data["data-tally-record"];
    return record === undefined ? [] : [record];
  });
  return [...new Set(records)].sort();
}

/** What the tracks say after each row of an input, worked out by hand. */
const COUNTS_AFTER_ROW = [
  {
    input: INSTALL_INPUTS.default,
    counts: [
      [1, 0],
      [1, 1],
      [2, 1],
      [3, 1],
    ],
  },
  {
    input: INSTALL_INPUTS.changed,
    counts: [
      [0, 1],
      [0, 2],
      [1, 2],
      [2, 2],
    ],
  },
  {
    input: INSTALL_INPUTS.mixed,
    counts: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [1, 2, 1],
      [1, 2, 2],
      [2, 2, 2],
      [2, 3, 2],
      [2, 4, 2],
    ],
  },
];

test("no word of the result is there before f68 and all of them at f68", () => {
  timingThemes.forEach((themeName) => {
    [12, 14, 38.75, 60, 67, 67.75].forEach((frame) => {
      const where = `${themeName} f${frame}`;
      const markup = _draw({ frame, themeName });
      const labels = getWordsFromMarkup(markup).map(({ label }) => {
        return label;
      });
      assert.ok(!labels.includes("Records by category"), where);
      // Only the category of each row, and none under the tool.
      const numBooks = labels.filter((label) => {
        return label === "Books";
      }).length;
      assert.equal(numBooks, 3, where);
      assert.deepEqual(_getCounts(markup), [], where);
      assert.doesNotMatch(markup, /data-tally-category/, where);
    });
    const shot = { frame: 68, themeName };
    const title = _getOpacities({ ...shot, label: "Records by category" });
    assert.ok(title.length === 1 && title[0] >= 0.9, `${themeName} ${title}`);
    const books = _getOpacities({ ...shot, label: "Books" });
    assert.ok(books.length === 4 && Math.min(...books) >= 0.9, themeName);
    const zeros = _getOpacities({ ...shot, label: "0" });
    assert.ok(zeros.length === 2 && Math.min(...zeros) >= 0.9, themeName);
  });
});

test("each row adds one segment and one to its own number on one frame", () => {
  timingThemes.forEach((themeName) => {
    COUNTS_AFTER_ROW.forEach(({ input, counts }) => {
      const none = counts[0].map(() => {
        return 0;
      });
      counts.forEach((after, index) => {
        const cue = 73 + 7 * index;
        const where = `${themeName} row ${index + 1}`;
        const earlier = _draw({ input, frame: cue - 0.25, themeName });
        assert.deepEqual(_getCounts(earlier), counts[index - 1] ?? none, where);
        assert.equal(_getSegments(earlier).length, index, where);
        const markup = _draw({ input, frame: cue, themeName });
        assert.deepEqual(_getCounts(markup), after, where);
        assert.deepEqual(
          _getSegments(markup),
          input.records.slice(0, index + 1).map(({ id }) => {
            return id;
          }),
          where,
        );
        listWordOpacities(markup).forEach(({ label, opacity }) => {
          assert.ok(opacity >= 0.9, `${where} ${label}`);
        });
      });
    });
  });
});

test("only the row that is read is marked, on the frame it is counted", () => {
  const { mixed } = INSTALL_INPUTS;
  timingThemes.forEach((themeName) => {
    assert.equal(
      _getMarked({
        mark: "data-reading-record",
        markup: _draw({ input: mixed, frame: 72.75, themeName }),
      }),
      undefined,
    );
    mixed.records.forEach(({ id }, index) => {
      [73, 79.75].forEach((first) => {
        // The last mark leaves a little earlier, before the hold.
        const frame = Math.min(first + 7 * index, 124.75);
        const markup = _draw({ input: mixed, frame, themeName });
        const marked = getPaintedInkFromMarkup(markup).filter(({ data }) => {
          return data["data-reading-record"] !== undefined;
        });
        const where = `${themeName} f${frame}`;
        assert.ok(marked.length > 0, where);
        const row = getUnion(
          getPaintedInkFromMarkup(markup).filter(({ data }) => {
            return data["data-source-record"] === id;
          }),
        )!;
        marked.forEach((ink) => {
          assert.ok(ink.opacity >= 0.9, where);
          assert.ok(isInside(ink, row), where);
        });
      });
    });
    const settled = _draw({ input: mixed, frame: 125, themeName });
    assert.doesNotMatch(settled, /data-reading-record/, themeName);
  });
});

/** Checks the one tool and the words of its place, and reads where it is. */
function _readToolPose({
  frame,
  themeName,
}: Readonly<Shot & { themeName: string }>) {
  const markup = _draw({ frame, themeName });
  const where = `${themeName} f${frame}`;
  const name = "Demo count utility";
  assert.equal(_getOpacities({ frame, themeName, label: name }).length, 1);
  const isSeated = frame >= 67;
  const isOccupied = markup.includes('data-socket-occupied="true"');
  assert.equal(isOccupied, isSeated, where);
  const words = ["Optional tool position", "Utility available"];
  const [now, other] = isSeated ? [...words].reverse() : words;
  const [opacity] = _getOpacities({ frame, themeName, label: now });
  assert.ok(opacity >= 0.9, where);
  assert.deepEqual(_getOpacities({ frame, themeName, label: other }), []);
  const tool = _getMarked({ mark: "data-utility-body", markup })!;
  return { frame, top: tool.top, tool, markup };
}

test("the tool is one thing that is seated exactly at f67", () => {
  timingThemes.forEach((themeName) => {
    const poses = getQuarterFrames({ from: 38, to: 70 }).map((frame) => {
      return _readToolPose({ frame, themeName });
    });
    const { tool: seated, markup } = poses[poses.length - 1];
    const socket = _getMarked({ mark: "data-tool-socket", markup })!;
    assert.ok(isInside(seated, socket), `${themeName} seated`);
    poses.slice(1).forEach(({ frame, top }, index) => {
      const step = top - poses[index].top;
      const where = `${themeName} f${frame}`;
      assert.ok(step >= -1e-6, `${where} runs back`);
      assert.ok(top <= seated.top + 1e-6, `${where} runs past`);
      if (frame <= 39 || frame > 67) {
        assert.ok(Math.abs(step) < 1e-6, `${where} moves`);
      }
    });
    assert.ok(poses.at(-14)!.top < seated.top, `${themeName} is early`);
  });
});

test("the tool does not land with a jump and strikes no word on its way", () => {
  ["classic", "slow-tempo", "overshooting-travel", "heavy-lines"].forEach(
    (themeName) => {
      const tops = [64, 65, 66, 67].map((frame) => {
        const markup = _draw({ frame, themeName });
        return _getMarked({ mark: "data-utility-body", markup })!.top;
      });
      const [before, last] = [tops[2] - tops[1], tops[3] - tops[2]];
      assert.ok(last <= 1.5 * before + 0.5, `${themeName} ${tops}`);
      [INSTALL_INPUTS.default, INSTALL_INPUTS.dense].forEach((input) => {
        getQuarterFrames({ from: 39, to: 67 }).forEach((frame) => {
          const markup = _draw({ input, frame, themeName });
          const tool = _getMarked({ mark: "data-utility-body", markup })!;
          const { utility } = input;
          const struck = getWordsFromMarkup(markup).filter((word) => {
            return !isInside(word, tool) && isOverlapping(word, tool);
          });
          assert.deepEqual(struck, [], `${themeName} f${frame}`);
          assert.ok(markup.includes(utility.operationLabel));
        });
      });
    },
  );
});

test("the choice appears at f39 and can be read by f47", () => {
  timingThemes.forEach((themeName) => {
    const label = "Team chooses to install";
    assert.deepEqual(_getOpacities({ frame: 38.75, themeName, label }), []);
    const [first] = _getOpacities({ frame: 39, themeName, label });
    assert.ok(first > 0, themeName);
    const [opacity] = _getOpacities({ frame: 47, themeName, label });
    assert.ok(opacity >= 0.9, themeName);
  });
});

test("the tool fades in from f12 and is there before the choice", () => {
  timingThemes.forEach((themeName) => {
    const label = "Demo count utility";
    assert.deepEqual(_getOpacities({ frame: 11.75, themeName, label }), []);
    const [first] = _getOpacities({ frame: 12, themeName, label });
    assert.ok(first > 0 && first < 1, `${themeName} ${first}`);
    assert.deepEqual(_getOpacities({ frame: 38, themeName, label }), [1]);
  });
});

test("a deferred tool stays outside and nothing is counted", () => {
  const input = INSTALL_INPUTS.deferred;
  timingThemes.forEach((themeName) => {
    const start = _getMarked({
      mark: "data-utility-body",
      markup: _draw({ input, frame: 38, themeName }),
    });
    [39, 66.75, 67, 68, 73, 100, 125, 165].forEach((frame) => {
      const markup = _draw({ input, frame, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(
        _getMarked({ mark: "data-utility-body", markup }),
        start,
        where,
      );
      assert.doesNotMatch(
        markup,
        /data-tally|data-reading|Records by category|Utility available/,
        where,
      );
      assert.equal(
        _getOpacities({ input, frame, themeName, label: "Install deferred" })
          .length,
        frame >= 67 ? 1 : 0,
        where,
      );
    });
  });
  [12, 67, 100, 165].forEach((frame) => {
    assert.doesNotMatch(_draw({ frame }), /Install deferred/);
  });
});

test("the source rows never change and everything rests from f125", () => {
  const getRows = (shot: Readonly<Shot>): string[] => {
    return getWordsFromMarkup(_draw(shot))
      .filter(({ left }) => {
        return left < 470;
      })
      .map(({ label, left, top }) => {
        return [label, left, top].join(" ");
      });
  };
  timingThemes.forEach((themeName) => {
    const input = INSTALL_INPUTS.mixed;
    const rows = getRows({ input, frame: 12, themeName });
    [45, 67, 73, 101, 122, 165].forEach((frame) => {
      assert.deepEqual(getRows({ input, frame, themeName }), rows, themeName);
    });
    assert.equal(
      _draw({ input, frame: 125, themeName }),
      _draw({ input, frame: 165, themeName }),
      themeName,
    );
  });
});

test("words, tool and marks stay clear of each other on every frame", () => {
  Object.entries(INSTALL_INPUTS).forEach(([name, input]) => {
    Array.from({ length: 58 }, (_, index) => {
      return 12 + index * 2;
    }).forEach((frame) => {
      const markup = _draw({ input, frame });
      const isEntering = frame > 39 && frame < 67;
      // The tool covers the edge of its place on the way in.
      const seen = isEntering
        ? markup.replace(/<rect data-tool-socket[^>]*><\/rect>/, "")
        : markup;
      const clashes = listWordClashes({ markup: seen });
      assert.deepEqual(clashes, [], `${name} f${frame}`);
    });
  });
});

test("nothing shows through the tool on its way over the edge of its place", () => {
  installStage.paintThemes.forEach((themeName) => {
    const markup = _draw({ frame: 53, themeName });
    const socketIndex = markup.indexOf("data-tool-socket");
    const toolIndex = markup.indexOf("data-utility-body");
    assert.ok(socketIndex >= 0 && toolIndex > socketIndex, themeName);
    const [card] = getPaintedInkFromMarkup(markup).filter(
      ({ data, right, left }) => {
        return data["data-utility-body"] !== undefined && right - left > 300;
      },
    );
    assert.equal(toRgba(card.color).a, 1, themeName);
    assert.equal(card.opacity, 1, themeName);
  });
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 42, 67, 66, 12, 73, 101, 122, 179, 0, 55, 80];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: INSTALL_INPUTS.mixed });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
