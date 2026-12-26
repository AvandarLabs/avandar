import assert from "node:assert/strict";
import test from "node:test";
import { getMarkedInk } from "../../ComponentMaterialReturn/__tests__/materialStage";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  BOUNDARY_INPUTS,
  boundaryStage,
  DEFERRED_INPUTS,
  drawBoundary,
  getProtectedGroups,
  getResultWords,
  isWithinSides,
  MOVED_INPUTS,
  readFrame,
} from "./boundaryStage";
import type { Input } from "../ProtectedWorkBoundary.schema";

const { getTheme, paintThemes } = boundaryStage;
const { default: usual, rescheduledHatch, changed } = BOUNDARY_INPUTS;
const { dense, denseRescheduled, narrowRun } = BOUNDARY_INPUTS;
const ALL_INPUTS = [...DEFERRED_INPUTS, ...MOVED_INPUTS];
const STAGE = { left: 0, top: 30, right: 960, bottom: 600 };

/** Eight blocks with every authored text at its longest, in one character. */
function _makeLongest({
  input,
  letter,
}: Readonly<{ input: Input; letter: string }>): Input {
  return {
    ...input,
    slots: input.slots.map((slot) => {
      const workLabel = slot.workLabel && letter.repeat(22);
      return { ...slot, label: letter.repeat(22), workLabel };
    }),
    request: { ...input.request, label: letter.repeat(24) },
    workerLabel: letter.repeat(24),
    labels: Object.fromEntries(
      Object.keys(input.labels).map((name) => {
        return [name, letter.repeat(32)];
      }),
    ) as Input["labels"],
  };
}

test("no word runs into a word, a line or the edge of the stage", () => {
  paintThemes.forEach((themeName) => {
    ALL_INPUTS.forEach((input, index) => {
      [37, 70, 150].forEach((frame) => {
        const markup = drawBoundary({ frame, input, themeName });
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
  ["classic", "avandar", "figtree-studio", "inter-studio"].forEach(
    (themeName) => {
      const wide = themeName === "classic" ? ["界"] : [];
      ["W", "@", "m", ...wide].forEach((letter) => {
        [dense, denseRescheduled, narrowRun].forEach((source) => {
          const input = _makeLongest({ input: source, letter });
          [70, 150].forEach((frame) => {
            const markup = drawBoundary({ frame, input, themeName });
            const where = `${themeName} ${letter} f${frame}`;
            assert.deepEqual(listWordClashes({ markup }), [], where);
          });
        });
      });
    },
  );
});

test("the card never runs over a word on its way", () => {
  ["classic", "avandar", "inter-studio"].forEach((themeName) => {
    ALL_INPUTS.forEach((input, index) => {
      const { label } = input.request;
      Array.from({ length: 41 }, (_, step) => {
        return 38 + step * 2;
      }).forEach((frame) => {
        const markup = drawBoundary({ frame, input, themeName });
        const card = readFrame({ frame, input, themeName }).get(
          "data-request-body",
        )!;
        const covered = getWordsFromMarkup(markup).filter((word) => {
          // The narrowest plan leaves its label no other place.
          const isLabel = input === narrowRun && word.label.length === 32;
          return !isLabel && word.label !== label && isOverlapping(word, card);
        });
        assert.deepEqual(covered, [], `${themeName} ${index} f${frame}`);
      });
    });
  });
});

test("a line over the plan marks every group of protected blocks", () => {
  paintThemes.forEach((themeName) => {
    ALL_INPUTS.forEach((input) => {
      const { get } = readFrame({ frame: 37, input, themeName });
      const groups = getProtectedGroups(input);
      const lines = groups.map(([first, ...rest]) => {
        const line = get("data-protected-group", first)!;
        const start = get("data-slot-body", first)!;
        const end = get("data-slot-body", rest.at(-1) ?? first)!;
        assert.ok(Math.abs(line.left - start.left) < 6, themeName);
        assert.ok(Math.abs(line.right - end.right) < 6, themeName);
        assert.ok(line.bottom <= start.top + 0.5, themeName);
        return line;
      });
      const label = getWordsFromMarkup(
        drawBoundary({ frame: 37, input, themeName }),
      ).filter(({ label: text, bottom, top }) => {
        const isAbove = bottom < lines[0].top + 2 && top > 100;
        return isAbove && text === input.labels.protected;
      });
      assert.equal(label.length, 1, themeName);
      const owner = lines.find((line) => {
        return label[0].left < line.right && label[0].right > line.left;
      });
      assert.ok(owner, themeName);
      assert.ok(owner.top - label[0].bottom < 12, themeName);
    });
  });
});

test("the result stands beside its card, joined by a short line", () => {
  paintThemes.forEach((themeName) => {
    ALL_INPUTS.forEach((input, index) => {
      const shot = { frame: 150, input, themeName };
      const { get } = readFrame(shot);
      const isDeferred = input.request.placement === "defer";
      const target = isDeferred
        ? get("data-waiting-place")!
        : get("data-request-body")!;
      const line = get("data-disposition-link")!;
      const [words] = getWordsFromMarkup(drawBoundary(shot))
        .filter(({ label, top }) => {
          return label === getResultWords(input) && top < 210;
        })
        .filter((word) => {
          const gap = isDeferred
            ? word.left - line.right
            : line.top - word.bottom;
          return gap >= 0 && gap < 12;
        });
      const where = `${themeName} ${index}`;
      assert.ok(words, where);
      if (isDeferred) {
        assert.ok(line.left - target.right < 8, where);
        assert.ok(words.left - target.right < 40, where);
        assert.ok(words.bottom <= target.bottom, where);
      } else {
        assert.ok(Math.abs(line.bottom - target.top) < 4, where);
        assert.ok(isWithinSides(line, target), where);
        assert.ok(line.left >= words.left - 3, where);
        assert.ok(target.top - words.bottom < 85, where);
      }
    });
  });
});

test("without names the kinds, the pattern and the result still tell", () => {
  const markup = drawBoundary({ frame: 150, input: changed });
  assert.doesNotMatch(markup, /data-slot-label=/);
  const words = getWordsFromMarkup(markup);
  const { get } = readFrame({ frame: 150, input: changed });
  changed.slots.forEach(({ id, kind }) => {
    const slot = get("data-slot-body", id)!;
    const isNamed = words.some((word) => {
      return word.label === changed.labels[kind] && isInside(word, slot);
    });
    assert.ok(isNamed, id);
    const pattern = get("data-protected-pattern", id);
    assert.equal(pattern !== undefined, kind !== "work", id);
  });
});

test("every kind and name stands in its own block at the same height", () => {
  paintThemes.forEach((themeName) => {
    [usual, rescheduledHatch, dense].forEach((input) => {
      const { get } = readFrame({ frame: 37, input, themeName });
      const words = getWordsFromMarkup(
        drawBoundary({ frame: 37, input, themeName }),
      );
      input.slots.forEach(({ id, label, kind, workLabel }) => {
        const slot = get("data-slot-body", id)!;
        const inside = words
          .filter((word) => {
            return isInside(word, slot);
          })
          .map((word) => {
            return word.label;
          });
        const expected = [label, input.labels[kind], workLabel].filter(Boolean);
        assert.deepEqual(inside.sort(), expected.sort(), `${themeName} ${id}`);
      });
    });
  });
});

test("no pattern runs behind words, and it stays behind the request", () => {
  paintThemes.forEach((themeName) => {
    ALL_INPUTS.forEach((input) => {
      const shot = { frame: 150, input, themeName };
      const ink = getPaintedInkFromMarkup(drawBoundary(shot));
      const patterns = getMarkedInk({ ink, name: "data-protected-pattern" });
      assert.ok(patterns.length > 0, themeName);
      getWordsFromMarkup(drawBoundary(shot)).forEach((word) => {
        patterns.forEach((pattern) => {
          assert.ok(
            !isOverlapping(word, pattern),
            `${themeName} ${word.label}`,
          );
        });
      });
      patterns.forEach(({ opacity }) => {
        assert.ok(opacity < 0.6, themeName);
      });
    });
  });
});

test("commitments look alike, and a free block shows that it is free", () => {
  const read = (id: string) => {
    const { get } = readFrame({ frame: 150, input: rescheduledHatch });
    return get("data-commitment-card", id);
  };
  const [first, second] = ["a", "b"].map((id) => {
    return read(id)!;
  });
  assert.equal(first.top, second.top);
  assert.equal(read("empty"), undefined);
  const { get } = readFrame({ frame: 150, input: rescheduledHatch });
  const card = get("data-request-body")!;
  assert.ok(Math.abs(card.top - first.top) < 2);
  assert.ok(Math.abs(card.bottom - first.bottom) < 2);
});

test("everything painted is on the stage", () => {
  paintThemes.forEach((themeName) => {
    ALL_INPUTS.forEach((input) => {
      [56, 70, 150].forEach((frame) => {
        const markup = drawBoundary({ frame, input, themeName });
        getPaintedInkFromMarkup(markup).forEach((box) => {
          assert.ok(isInside(box, STAGE), themeName);
        });
      });
    });
  });
});

test("words can be read on what they stand on, in light themes too", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [usual, rescheduledHatch, changed].forEach((input) => {
      [70, 150].forEach((frame) => {
        const markup = drawBoundary({ frame, input, themeName });
        const where = `${themeName} f${frame}`;
        assert.deepEqual(listFaintWords({ markup, ground }), [], where);
      });
    });
  });
});

test("nothing is red, for a request may well turn away", () => {
  ALL_INPUTS.forEach((input) => {
    [70, 100, 150].forEach((frame) => {
      const markup = drawBoundary({ frame, input });
      const colors = [...markup.matchAll(/"#([0-9a-f]{2})([0-9a-f]{2})/gi)];
      assert.ok(colors.length > 0);
      colors.forEach(([color, red, green]) => {
        const isRed = parseInt(red, 16) > 170 && parseInt(green, 16) < 110;
        assert.ok(!isRed, color);
      });
    });
  });
});

test("words keep the size of the theme where they have room", () => {
  const markup = drawBoundary({ frame: 150, input: usual });
  const sizes = [...markup.matchAll(/font-size="([^"]+)"/g)].map(([, size]) => {
    return Number(size);
  });
  assert.equal(Math.min(...sizes), 12);
  assert.equal(Math.max(...sizes), 14);
});
