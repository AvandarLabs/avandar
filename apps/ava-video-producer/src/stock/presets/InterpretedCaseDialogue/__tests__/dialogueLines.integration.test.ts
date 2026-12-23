/** However thick or round a theme draws, nothing runs into anything else. */
import assert from "node:assert/strict";
import test from "node:test";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  getDistance,
  isInside,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getInputNames, INPUTS, readFrame, themeNames } from "./dialogueStage";

/** Bare canvas between any two cards, with room for hand-drawn lines. */
const CARD_GAP = 4;
/** Where the legs of the table end. */
const FLOOR = 526;

themeNames.forEach((themeName) => {
  test(`no card's outline reaches another card under ${themeName}`, () => {
    (["default", "changed"] as const).forEach((name) => {
      const input = INPUTS[name];
      const boxes = readFrame({ frame: 124, input, themeName }).cards.map(
        ({ box }) => {
          return box!;
        },
      );
      assert.equal(boxes.length, 4);
      boxes.forEach((box, index) => {
        boxes.slice(index + 1).forEach((other) => {
          const distance = getDistance(box, other);
          assert.ok(distance >= CARD_GAP, `${name}: ${distance}`);
        });
      });
    });
  });
});

/** Letters may touch an outline without lying on it. */
const ROUNDING = 0.01;

themeNames.forEach((themeName) => {
  test(`no words of a card lie on its outline under ${themeName}`, () => {
    getInputNames(themeName).forEach((name) => {
      const { cards, texts } = readFrame({
        frame: 124,
        input: INPUTS[name],
        themeName,
      });
      const letters = texts.map(getLetterBoxFromDrawnText);
      cards.forEach(({ box, line, role, speaker }) => {
        const { left, right, top, bottom } = box!;
        const reach = line - ROUNDING;
        const inner = {
          left: left + reach,
          right: right - reach,
          top: top + reach,
          bottom: bottom - reach,
        };
        letters
          .filter((words) => {
            return isInside(words, box!);
          })
          .forEach((words) => {
            const over = words.bottom - inner.bottom;
            const message = `${name}: ${speaker} ${role} by ${over}`;
            assert.ok(isInside(words, inner), message);
          });
      });
    });
  });
});

/** Whether a rounded card's corners leave every corner of a box alone. */
function _isInsideRoundedCard({
  box,
  card,
  radius,
}: Readonly<{ box: Box; card: Box; radius: number }>): boolean {
  return [box.left - card.left, card.right - box.right].every((dx) => {
    return [box.top - card.top, card.bottom - box.bottom].every((dy) => {
      return (
        dx >= radius ||
        dy >= radius ||
        Math.hypot(radius - dx, radius - dy) < radius
      );
    });
  });
}

["classic", "round-card-corners"].forEach((themeName) => {
  test(`no corner of a card cuts into its words or its mark under ${themeName}`, () => {
    const { markup, cards, ink, texts } = readFrame({
      frame: 124,
      input: INPUTS.loose,
      themeName,
    });
    const outline = markup.match(/<rect[^>]*data-bubble[^>]*>/)![0];
    const radius = Number(outline.match(/ rx="([^"]*)"/)![1]);
    const marks = ink.filter(({ data }) => {
      return "data-role-mark" in data;
    });
    const contents = [...texts.map(getLetterBoxFromDrawnText), ...marks];
    cards.forEach(({ box: card }) => {
      const own = contents.filter((box) => {
        return isInside(box, card!);
      });
      assert.ok(own.length >= 4);
      own.forEach((box) => {
        assert.ok(_isInsideRoundedCard({ box, card: card!, radius }));
      });
    });
  });
});

["classic", "thickest-lines"].forEach((themeName) => {
  test(`an interpretation has a finer outline than its source under ${themeName}`, () => {
    const { markup } = readFrame({
      frame: 124,
      input: INPUTS.default,
      themeName,
    });
    const [original, echo] = ["original", "interpreted"].map((role) => {
      const [, card] = markup.split(`data-wording="${role}"`);
      return Number(card.match(/stroke-width="([\d.]+)"/)![1]);
    });
    assert.ok(echo < original, `${echo} against ${original}`);
  });
});

["classic", "thickest-lines"].forEach((themeName) => {
  test(`raised arms leave the sightline clear under ${themeName}`, () => {
    [30, 86].forEach((frame) => {
      const { ink } = readFrame({ frame, input: INPUTS.default, themeName });
      const [arms, sightline] = ["data-gesture", "data-sightline"].map(
        (name) => {
          return ink.filter(({ data }) => {
            return name in data;
          });
        },
      );
      assert.ok(arms.length > 0 && sightline.length > 0);
      arms.forEach((arm) => {
        sightline.forEach((line) => {
          assert.ok(getDistance(arm, line) > 0, `f${frame}`);
        });
      });
    });
  });

  test(`the table still stands on visible legs under ${themeName}`, () => {
    const { scenery } = readFrame({
      frame: 0,
      input: INPUTS.default,
      themeName,
    });
    const tops = scenery.filter(({ left, right, top, data }) => {
      return !("data-sightline" in data) && right - left > 150 && top > 470;
    });
    assert.equal(tops.length, 2);
    tops.forEach(({ bottom }) => {
      assert.ok(FLOOR - bottom >= 14, `legs of ${FLOOR - bottom}`);
    });
  });
});
