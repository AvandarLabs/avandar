/** The folded journal, its opening, and the words it opens to. */
import assert from "node:assert/strict";
import { prop } from "@avandar/utils";
import {
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getBox,
  getNames,
  getOpacity,
  getTheme,
  grow,
  INPUTS,
  readFrame,
  testUnderEveryTheme,
  VISIBLE_OPACITY,
} from "./journalStage";
import type { DrawnText } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import type { Input } from "../JournalReceipts.schema";

function _getTextsWithLabel({
  texts,
  label,
}: Readonly<{ texts: readonly DrawnText[]; label: string }>): DrawnText[] {
  return texts.filter((text) => {
    return text.label === label;
  });
}

/** How many entries use a label, so that equal labels are all accounted for. */
function _getCount({
  input,
  label,
}: Readonly<{ input: Input; label: string }>): number {
  return input.entries.filter((entry) => {
    return entry.label === label;
  }).length;
}

testUnderEveryTheme(
  "the connection returns before any entry is named",
  (themeName) => {
    getNames(themeName)
      .filter((name) => {
        // Dense captions all say the same.
        return !name.startsWith("dense");
      })
      .forEach((name) => {
        const input = INPUTS[name];
        const has = ({
          frame,
          label,
        }: Readonly<{ frame: number; label: string }>): boolean => {
          const { texts } = readFrame({ frame, input, themeName });
          return _getTextsWithLabel({ texts, label }).length > 0;
        };
        const { disconnected, reconnected } = input.copy;
        const states = [12, 36, 36.25, 37, 59, 150].map((frame) => {
          return [
            has({ frame, label: disconnected }),
            has({ frame, label: reconnected }),
          ];
        });
        assert.deepEqual(states, [
          ...[12, 36].map(() => {
            return [true, false];
          }),
          ...[36.25, 37, 59, 150].map(() => {
            return [false, true];
          }),
        ]);
        const [{ label }] = input.entries;
        assert.ok(!has({ frame: 37, label }), `${name}: early label`);
      });
  },
);

testUnderEveryTheme(
  "every note is open, raised and named from f52 until a receipt leaves",
  (themeName) => {
    getNames(themeName).forEach((name) => {
      const input = INPUTS[name];
      const early = readFrame({ frame: 30, input, themeName });
      const settled = readFrame({ frame: 52, input, themeName });
      const { label } = input.entries[0];
      const count = _getCount({ input, label });
      [48, 52, 59].forEach((frame) => {
        const { texts } = readFrame({ frame, input, themeName });
        const words = _getTextsWithLabel({ texts, label });
        assert.equal(words.length, count, `${name} f${frame}`);
        const least = frame === 48 ? VISIBLE_OPACITY : 0.999;
        assert.ok(
          getOpacity(words.flatMap(prop("lines"))) >= least,
          `${name} f${frame}: faint`,
        );
      });
      [early, settled].forEach(({ rises, receipts }) => {
        assert.ok(
          rises.every((rise) => {
            return rise === 28;
          }),
        );
        assert.deepEqual(receipts.flat(), []);
      });
      [52.25, 56, 59, 59.75].forEach((frame) => {
        const { markup } = readFrame({ frame, input, themeName });
        assert.equal(markup, settled.markup, `${name} f${frame}: not still`);
      });
      const boxes = [...settled.notes.values()].map(getBox);
      boxes.forEach((box, index) => {
        boxes.slice(index + 1).forEach((other) => {
          assert.ok(!isOverlapping(grow(box, -3), grow(other, -3)), name);
        });
      });
    });
  },
);

testUnderEveryTheme("words stand clear of lines and words", (themeName) => {
  const { elevated, surface } = getTheme(themeName).semantic.color;
  getNames(themeName).forEach((name) => {
    const input = INPUTS[name];
    [30, 52, 150].forEach((frame) => {
      const { texts, ink } = readFrame({ frame, input, themeName });
      const lines = ink.filter(({ color, opacity }) => {
        return color !== elevated && color !== surface && opacity > 0;
      });
      texts.forEach((text, index) => {
        const place = `${name} f${frame}: ${text.label}`;
        assert.ok(
          isInside(text, { left: 0, top: 0, right: 960, bottom: 600 }),
          place,
        );
        texts.slice(index + 1).forEach((other) => {
          assert.ok(!isOverlapping(text, other), `${place}, ${other.label}`);
        });
        lines.forEach((line) => {
          assert.ok(
            !isOverlapping(text, line),
            `${place} ${JSON.stringify([text, line])}`,
          );
        });
      });
    });
  });
});

testUnderEveryTheme("without receipts nothing moves or closes", (themeName) => {
  (["no receipts", "no receipts in columns"] as const).forEach((name) => {
    const input = INPUTS[name];
    const settled = readFrame({ frame: 52, input, themeName });
    [60, 80, 100, 128, 150, 179].forEach((frame) => {
      const { markup } = readFrame({ frame, input, themeName });
      assert.equal(markup, settled.markup, `${name} f${frame}`);
    });
    assert.deepEqual(settled.rises, [28]);
    assert.doesNotMatch(settled.markup, /data-pocket-emptied/);
  });
});
