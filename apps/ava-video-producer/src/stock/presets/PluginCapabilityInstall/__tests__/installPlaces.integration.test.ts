import assert from "node:assert/strict";
import test from "node:test";
import { toRgba } from "@mantine/core";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
  type Word,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  getUnion,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { INSTALL_INPUTS, installStage } from "./installStage";

const { draw, getTheme, paintThemes } = installStage;

function _getMiddle({ left, right }: Pick<Word, "left" | "right">): number {
  return (left + right) / 2;
}

test("the name of the field stands over the middle of its own column", () => {
  [INSTALL_INPUTS.default, INSTALL_INPUTS.hiddenIds].forEach((input) => {
    [12, 38, 67, 100, 167].forEach((frame) => {
      const markup = draw({ input, frame });
      const words = getWordsFromMarkup(markup);
      const heading = words.find(({ label }) => {
        return label === "Category";
      })!;
      const cells = getUnion(
        getPaintedInkFromMarkup(markup).filter(({ data }) => {
          return data["data-category-cell"] !== undefined;
        }),
      )!;
      assert.ok(Math.abs(_getMiddle(heading) - _getMiddle(cells)) <= 1);
      const values = words.filter(({ label, left }) => {
        return left < 470 && ["Books", "Tools"].includes(label);
      });
      assert.equal(values.length, 4);
      values.forEach((value) => {
        assert.ok(Math.abs(_getMiddle(value) - _getMiddle(cells)) <= 1);
      });
      assert.ok(heading.bottom < cells.top);
    });
  });
});

test("the title of the result stands right over its first count", () => {
  ["classic", "avandar", "figtree-studio", "inter-studio"].forEach(
    (themeName) => {
      const input = INSTALL_INPUTS.default;
      const markup = draw({ input, frame: 96, themeName });
      const title = getWordsFromMarkup(markup).find(({ label }) => {
        return label === "Records by category";
      })!;
      const track = getUnion(
        getPaintedInkFromMarkup(markup).filter(({ data }) => {
          return data["data-tally-category"] === "book";
        }),
      )!;
      // 40 px of a 1280 px wide picture.
      assert.ok(track.top - title.bottom <= 30, themeName);
      assert.ok(track.top - title.bottom > 0, themeName);
      assert.ok(title.left >= 495, themeName);
    },
  );
});

test("a category without rows has an empty track and 0", () => {
  const markup = draw({ input: INSTALL_INPUTS.dense, frame: 125 });
  const segments = ["bookWWWWWWWWWWWW", "toolWWWWWWWWWWWW", "emptyWWWWWWWWWWW"]
    .map((category) => {
      const inCategory = getPaintedInkFromMarkup(markup).filter(({ data }) => {
        return data["data-tally-category"] === category;
      });
      assert.ok(inCategory.length > 0, "a track");
      return inCategory.filter(({ data }) => {
        return data["data-tally-record"] !== undefined;
      });
    })
    .map((inks) => {
      return new Set(
        inks.map(({ data }) => {
          return data["data-tally-record"];
        }),
      ).size;
    });
  assert.deepEqual(segments, [8, 0, 0]);
  const counts = getWordsFromMarkup(markup).filter(({ label, left }) => {
    return left > 700 && /^\d$/.test(label);
  });
  assert.deepEqual(
    counts.map(({ label }) => {
      return label;
    }),
    ["8", "0", "0"],
  );
});

test("segments are apart and stay on their own track", () => {
  paintThemes.forEach((themeName) => {
    const markup = draw({
      input: INSTALL_INPUTS.dense,
      frame: 125,
      themeName,
    });
    const inks = getPaintedInkFromMarkup(markup);
    const boxes = INSTALL_INPUTS.dense.records.map(({ id }) => {
      return getUnion(
        inks.filter(({ data }) => {
          return data["data-tally-record"] === id;
        }),
      )!;
    });
    boxes.slice(1).forEach((box, index) => {
      assert.ok(box.left - boxes[index].right >= 1, `${themeName} ${index}`);
    });
  });
});

(["default", "minimum", "dense", "denseDeferred", "mixed"] as const).forEach(
  (name) => {
    test(`no words run into words, lines or the edge in any theme: ${name}`, () => {
      paintThemes.forEach((themeName) => {
        [12, 39, 67, 73, 125].forEach((frame) => {
          const input = INSTALL_INPUTS[name];
          const markup = draw({ frame, input, themeName });
          const where = `${name} ${themeName} f${frame}`;
          assert.deepEqual(listWordClashes({ markup }), [], where);
        });
      });
    });
  },
);

test("every word is readable on its own card in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [38, 47, 67, 68, 73, 94, 165].forEach((frame) => {
      const markup = draw({ frame, input: INSTALL_INPUTS.default, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listFaintWords({ markup, ground }), [], where);
    });
  });
});

test("a row that was not read yet is never stronger than one that was", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground, surface } = getTheme(themeName).semantic.color;
    const card = toRgba(surface).a === 1 ? surface : ground;
    const inks = getPaintedInkFromMarkup(
      draw({ frame: 80, input: INSTALL_INPUTS.default, themeName }),
    );
    const getContrast = (isRead: string) => {
      const marks = inks.filter(({ data }) => {
        return data["data-record-read"] === isRead;
      });
      assert.ok(marks.length > 0, `${themeName} ${isRead}`);
      return Math.max(
        ...marks.map(({ color, opacity }) => {
          return getPaintedContrast({ fill: color, opacity, ground: card });
        }),
      );
    };
    assert.ok(getContrast("false") <= getContrast("true") + 0.05, themeName);
  });
});

test("the mark of the row being read follows the theme", () => {
  assertFollowsSentinelTheme({
    request: {
      preset: "plugin-capability-install",
      schemaVersion: 1,
      input: INSTALL_INPUTS.mixed,
    },
    frames: [20, 50, 73, 101, 140],
    marks: ["data-reading-record", "data-tally-record", "data-tool-socket"],
  });
});
