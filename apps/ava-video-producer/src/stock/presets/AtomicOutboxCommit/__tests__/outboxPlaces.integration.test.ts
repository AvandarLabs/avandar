import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  getUnion,
  isOverlapping,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { OUTBOX_INPUTS, outboxStage } from "./outboxStage";

const { draw, getTheme, paintThemes } = outboxStage;

/** The least room between a card's edge and what stands on the card. */
const INSET = 8;
/** The frame around both halves. */
const FRAME = { left: 70, top: 140, right: 890, bottom: 500 };

/** The round marks that words must also keep clear of. */
function _isMark({ data }: Ink): boolean {
  return ["data-commit-stamp", "data-abort-mark"].some((name) => {
    return data[name] !== undefined;
  });
}

function _getInk({
  ink,
  name,
  value,
}: Readonly<{ ink: Ink[]; name: string; value?: string }>): Ink[] {
  return ink.filter(({ data }) => {
    return value === undefined
      ? data[name] !== undefined
      : data[name] === value;
  });
}

(["default", "dense", "denseAbort"] as const).forEach((name) => {
  test(`no words run into words, marks or the edge in any theme: ${name}`, () => {
    const input = OUTBOX_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [28, 72, 95, 111, 139].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const where = `${name} ${themeName} f${frame}`;
        assert.deepEqual(
          listWordClashes({ markup, isMark: _isMark }),
          [],
          where,
        );
      });
    });
  });
});

test("every word on a card keeps its distance from the card's edge", () => {
  paintThemes.forEach((themeName) => {
    (["default", "dense"] as const).forEach((name) => {
      [95, 139].forEach((frame) => {
        const input = OUTBOX_INPUTS[name];
        const markup = draw({ frame, input, themeName });
        const ink = getPaintedInkFromMarkup(markup);
        const cards = ["record", "journal", "draft-local", "draft-journal"];
        const boxes = cards.flatMap((value) => {
          const box = getUnion(_getInk({ ink, name: "data-card", value }));
          return box ? [box] : [];
        });
        assert.equal(boxes.length, frame === 95 ? 4 : 2);
        const words = getWordsFromMarkup(markup);
        const inside = words.filter((word) => {
          return boxes.some((box) => {
            return isOverlapping(word, box);
          });
        });
        assert.ok(inside.length >= (frame === 95 ? 8 : 6));
        inside.forEach((word) => {
          const where = `${themeName} ${name} f${frame} ${word.label}`;
          const box = boxes.find((candidate) => {
            return isOverlapping(word, candidate);
          });
          assert.ok(box);
          assert.ok(word.left - box.left >= INSET, where);
          assert.ok(box.right - word.right >= INSET, where);
          assert.ok(word.top - box.top >= INSET, where);
          assert.ok(box.bottom - word.bottom >= INSET, where);
        });
      });
    });
  });
});

test("the one stamp stands well inside the frame, clear of every card", () => {
  paintThemes.forEach((themeName) => {
    (["default", "abort"] as const).forEach((name) => {
      const input = OUTBOX_INPUTS[name];
      const ink = getPaintedInkFromMarkup(
        draw({ frame: 111, input, themeName }),
      );
      const stamp = getUnion(ink.filter(_isMark));
      assert.ok(stamp, `${themeName} ${name}`);
      assert.ok(FRAME.bottom - stamp.bottom >= INSET, themeName);
      assert.ok(stamp.top - FRAME.top >= INSET, themeName);
      assert.equal(Math.round((stamp.left + stamp.right) / 2), 480);
      _getInk({ ink, name: "data-card" }).forEach((card) => {
        assert.ok(!isOverlapping(stamp, card), themeName);
      });
    });
  });
});

test("cards, frame and clamp keep apart under any lines", () => {
  paintThemes.forEach((themeName) => {
    const ink = getPaintedInkFromMarkup(
      draw({ frame: 95, input: OUTBOX_INPUTS.default, themeName }),
    );
    const boxes = ["record", "journal", "draft-local", "draft-journal"].map(
      (value) => {
        const box = getUnion(_getInk({ ink, name: "data-card", value }));
        assert.ok(box, value);
        return box;
      },
    );
    const clamp = getUnion(_getInk({ ink, name: "data-commit-latch" }));
    assert.ok(clamp);
    [...boxes, clamp].forEach((box, index, all) => {
      all.slice(index + 1).forEach((other) => {
        assert.ok(!isOverlapping(box, other), `${themeName} ${index}`);
      });
    });
  });
});

test("a draft never stands out more than the lasting state", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const ink = getPaintedInkFromMarkup(
      draw({ frame: 95, input: OUTBOX_INPUTS.default, themeName }),
    );
    const getStrength = (value: string): number => {
      return Math.max(
        ..._getInk({ ink, name: "data-card-edge", value }).map(
          ({ color, opacity }) => {
            return getPaintedContrast({ fill: color, opacity, ground });
          },
        ),
      );
    };
    const [record, draft] = ["record", "draft-local"].map(getStrength);
    assert.ok(draft < record, `${themeName}: ${draft}, ${record}`);
    assert.ok(draft > 1.4, `${themeName}: ${draft}`);
  });
});

test("every word is readable on its own card in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [28, 95, 111, 139].forEach((frame) => {
      const input = OUTBOX_INPUTS.default;
      const markup = draw({ frame, input, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listFaintWords({ markup, ground }), [], where);
    });
  });
});

test("labels follow the theme's type scale as far as they have room", () => {
  const getSizes = (themeName: string) => {
    const { texts } = getDrawnStockPaintFromMarkup(
      draw({ frame: 150, input: OUTBOX_INPUTS.default, themeName }),
    );
    return ["Fictional example", "Local record", "Both committed"].map(
      (label) => {
        return texts.find(propEq("label", label))?.fontSize;
      },
    );
  };
  assert.deepEqual(getSizes("classic"), [18, 16, 20]);
  getSizes("classic-type-40-spaced-0").forEach((size) => {
    assert.ok(size && size >= 18, `${size}`);
  });
});
