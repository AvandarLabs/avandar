import assert from "node:assert/strict";
import test from "node:test";
import {
  getMarkedBox,
  getMarkedInk,
} from "../../ComponentMaterialReturn/__tests__/materialStage";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  ATTRIBUTION_INPUTS,
  attributionStage,
  drawAttribution,
  ENTRY_CUES,
} from "./attributionStage";
import type { Input } from "../ActorAttributionSplit.schema";

const { getTheme, paintThemes } = attributionStage;
const { default: usual, changed, swapped, dense } = ATTRIBUTION_INPUTS;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };
const BUILT_IN = ["classic", "avandar", "figtree-studio", "inter-studio"];

/** An input with every authored text at its longest, in one character. */
function _makeLongest(letter: string): Input {
  const label = letter.repeat(24);
  const relabel = <Item extends { label: string }>(item: Item): Item => {
    return { ...item, label };
  };
  const { copy, collaborators, accounts, events } = usual;
  return {
    ...usual,
    collaborators: collaborators.map(relabel),
    accounts: accounts.map(relabel),
    events: events.map(relabel),
    copy: Object.fromEntries(
      Object.keys(copy).map((name) => {
        return [name, letter.repeat(48)];
      }),
    ) as Input["copy"],
  };
}

test("no word runs into a word, a line or the edge of the stage", () => {
  paintThemes.forEach((themeName) => {
    [usual, changed, dense, _makeLongest("@")].forEach((input, index) => {
      [14, 33, 93, 110, 150].forEach((frame) => {
        const markup = drawAttribution({ frame, input, themeName });
        assert.deepEqual(
          listWordClashes({ markup }),
          [],
          `${themeName} input ${index} f${frame}`,
        );
      });
    });
  });
});

test("the longest words of every field stay apart, whatever they are", () => {
  BUILT_IN.forEach((themeName) => {
    ["W", "@", "m"].forEach((letter) => {
      const input = _makeLongest(letter);
      const markup = drawAttribution({ frame: 150, input, themeName });
      assert.deepEqual(listWordClashes({ markup }), [], themeName + letter);
    });
  });
});

test("every name stays in its own stamp", () => {
  paintThemes.forEach((themeName) => {
    [usual, dense].forEach((input) => {
      [14, 150].forEach((frame) => {
        const markup = drawAttribution({ frame, input, themeName });
        const words = getWordsFromMarkup(markup);
        const stamps = [
          ...input.events.map(({ id }) => {
            return { name: "data-stamp-event", value: id };
          }),
          ...input.collaborators.map(({ id }) => {
            return { name: "data-own-stamp", value: id };
          }),
          { name: "data-shared-stamp", value: undefined },
        ].flatMap((mark) => {
          return getMarkedBox({ markup, ...mark }) ?? [];
        });
        stamps.forEach((stamp) => {
          const inside = words.filter((word) => {
            return isOverlapping(word, stamp);
          });
          const where = `${themeName} f${frame} ${stamp.left} ${stamp.top}`;
          assert.equal(inside.length, 1, where);
          assert.ok(isInside(inside[0], stamp), where);
        });
      });
    });
  });
});

test("everything painted is on the stage", () => {
  paintThemes.forEach((themeName) => {
    [14, 26, 50, 102, 124, 150].forEach((frame) => {
      const markup = drawAttribution({ frame, themeName });
      getPaintedInkFromMarkup(markup).forEach((box) => {
        assert.ok(isInside(box, STAGE), `${themeName} f${frame}`);
      });
    });
  });
});

test("a flying mark touches no word, no stamp and no finished row", () => {
  paintThemes.forEach((themeName) => {
    const isClassic = themeName === "classic";
    (isClassic ? [usual, swapped, dense] : [dense]).forEach((input) => {
      ENTRY_CUES.forEach(({ leave, land }, index) => {
        const { id } = input.events[index];
        const frames = isClassic
          ? getQuarterFrames({ from: leave, to: land })
          : [leave, leave + 4, land - 1];
        frames.forEach((frame) => {
          const markup = drawAttribution({ frame, input, themeName });
          const ink = getPaintedInkFromMarkup(markup);
          const mark = getMarkedBox({
            markup,
            name: "data-record-mark",
            value: id,
          })!;
          const others = [
            ...getWordsFromMarkup(markup),
            ...["data-stamp-event", "data-own-stamp", "data-shared-stamp"]
              .flatMap((name) => {
                return getMarkedInk({ ink, name });
              })
              .filter(({ opacity }) => {
                return opacity > 0;
              }),
            ...getMarkedInk({ ink, name: "data-record-mark" }).filter(
              ({ data }) => {
                return data["data-record-mark"] !== id;
              },
            ),
          ];
          others.forEach((other) => {
            const where = `${themeName} entry ${index + 1} f${frame}`;
            assert.ok(!isOverlapping(mark, other), where);
          });
        });
      });
    });
  });
});

test("on its way down a mark keeps to the gutter beside the record", () => {
  ENTRY_CUES.forEach(({ leave, land }, index) => {
    const { id } = usual.events[index];
    const boxes = getQuarterFrames({ from: leave, to: land }).map((frame) => {
      const markup = drawAttribution({ frame });
      return getMarkedBox({ markup, name: "data-record-mark", value: id })!;
    });
    boxes.slice(1).forEach((box, step) => {
      const before = boxes[step];
      // A step around a corner is part level and part upright.
      if (box.left - before.left < 1e-6 && box.top !== before.top) {
        assert.ok(box.left >= 515 && box.right <= 555, `${index} ${step}`);
      }
    });
  });
});

test("words can be read on what they stand on, in light themes too", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [14, 33, 93, 150].forEach((frame) => {
      const markup = drawAttribution({ frame, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listFaintWords({ markup, ground }), [], where);
    });
  });
});

test("shared rows are as readable as own rows, and stand out no more", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const markup = drawAttribution({ frame: 150, themeName });
    const ink = getPaintedInkFromMarkup(markup);
    const outlines = usual.events.map(({ id }) => {
      return Math.max(
        ...getMarkedInk({ ink, name: "data-record-mark", value: id }).map(
          ({ color, opacity }) => {
            return getPaintedContrast({ fill: color, opacity, ground });
          },
        ),
      );
    });
    const [first, second, third, fourth] = outlines;
    assert.ok(Math.max(first, second) <= Math.min(third, fourth) + 0.05);
    assert.ok(Math.min(first, second) >= 1.4, `${themeName} ${first}`);
    const fills = [
      ...markup.matchAll(/data-event="[^"]*".*?<text[^>]*fill="([^"]*)"/gs),
    ];
    assert.equal(
      new Set(
        fills.map(([, fill]) => {
          return fill;
        }),
      ).size,
      1,
    );
  });
});

test("words keep the size of the theme where they have room", () => {
  const read = (input: Input): number[] => {
    const markup = drawAttribution({ frame: 150, input });
    return [...markup.matchAll(/font-size="(\d+)"/g)].map(([, size]) => {
      return Number(size);
    });
  };
  assert.ok(Math.min(...read(usual)) >= 12);
  assert.ok(
    read(usual).filter((size) => {
      return size === 14;
    }).length >= 12,
  );
  assert.ok(Math.min(...read(dense)) === 12);
});
