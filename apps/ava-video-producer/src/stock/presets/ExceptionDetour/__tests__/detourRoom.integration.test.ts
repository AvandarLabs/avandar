/** Every word and mark in its own room, on both sides, under every theme. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  getDistance,
  getUnion,
  isInside,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getInputNames,
  getPart,
  getWords,
  INPUTS,
  readFrame,
  themeNames,
  type DetourFrame,
} from "./detourStage";

const CANVAS = { left: 20, top: 20, right: 940, bottom: 580 };
/** The approach, the exception, the handover of the name, and the hold. */
const FRAMES = [30, 36, 42, 52, 66, 78, 118, 122, 149];

/** Everything words have to stay clear of, in small boxes along each curve. */
function _getMarks({
  ink,
}: Readonly<DetourFrame>): Array<Box & { name: string }> {
  return ink
    .filter(({ data }) => {
      // The card holds its own words, and the case ends on its edge.
      return !("data-exception-card" in data);
    })
    .map((box) => {
      return { ...box, name: Object.keys(box.data).join() };
    });
}

themeNames.forEach((themeName) => {
  test(`all words are clear of marks and each other under ${themeName}`, () => {
    getInputNames(themeName).forEach((name) => {
      const input = INPUTS[name];
      FRAMES.forEach((frame) => {
        const read = readFrame({ frame, input, themeName });
        const where = `${name} f${frame}`;
        const words = getWords(read);
        const marks = _getMarks(read);
        const card = getPart(read, "data-exception-card");
        words.forEach((word, index) => {
          assert.ok(isInside(word, CANVAS), `${where}: ${word.label} outside`);
          words.slice(index + 1).forEach((other) => {
            assert.ok(
              !isOverlapping(word, other),
              `${where}: ${word.label} on ${other.label}`,
            );
          });
          marks.forEach((mark) => {
            // A curve's box is wider than its line, so only straight marks
            // and the case are judged by it. The trace is sampled below.
            if (!mark.name.includes("data-exception-route")) {
              assert.ok(
                !isOverlapping(word, mark),
                `${where}: ${word.label} on ${mark.name}`,
              );
            }
          });
          if (card) {
            // Two outcomes may read the same, so its place tells which it is.
            const isOutcome =
              word.label === input.exception.outcome &&
              isOverlapping(word, card);
            assert.ok(
              isOutcome ? isInside(word, card) : !isOverlapping(word, card),
              `${where}: ${word.label} at the card`,
            );
          }
        });
      });
    });
  });
});

themeNames.forEach((themeName) => {
  test(`the condition stays beside the switch under ${themeName}`, () => {
    getInputNames(themeName).forEach((name) => {
      const input = INPUTS[name];
      [53, 73, 100, 149].forEach((frame) => {
        const read = readFrame({ frame, input, themeName });
        const callout = getUnion(
          getWords(read).filter(({ label }) => {
            return [
              input.pathLabels.exception,
              ...(frame > 53 ? [input.exception.condition] : []),
            ].includes(label);
          }),
        );
        const gate = getPart(read, "data-rule-gate");
        assert.ok(callout && gate);
        const distance = getDistance(callout, gate);
        // On its first frame only the exception's name is there.
        const limit = frame > 53 ? 16 : 200;
        assert.ok(distance <= limit, `${name} f${frame}: ${distance}`);
      });
    });
  });
});

themeNames.forEach((themeName) => {
  test(`the trace clears every word along its way under ${themeName}`, () => {
    getInputNames(themeName).forEach((name) => {
      const input = INPUTS[name];
      const read = readFrame({ frame: 149, input, themeName });
      const reach = Number(
        read.markup
          .split('data-exception-route="true"')[1]
          .match(/stroke-width="([^"]*)"/)![1],
      );
      const words = getWords(read).filter(({ label }) => {
        return label !== input.exception.outcome;
      });
      [74, 78, 82, 86, 90, 93, 96, 99, 102, 106, 111, 117].forEach((frame) => {
        const { marker } = readFrame({ frame, input, themeName });
        const radius = Math.max(8, reach / 2 + 1.5);
        const box = {
          left: marker.x - radius,
          right: marker.x + radius,
          top: marker.y - radius,
          bottom: marker.y + radius,
        };
        words.forEach((word) => {
          assert.ok(
            !isOverlapping(word, box),
            `${name} f${frame}: the case on ${word.label}`,
          );
        });
      });
    });
  });
});
