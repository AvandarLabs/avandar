/** The order of the steps: model, instruction, computation, response. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  getUnion,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getInkWithData,
  getOpacity,
  getTheme,
  INPUTS,
  getNames,
  readFrame,
  testUnderEveryTheme,
  VISIBLE_OPACITY,
} from "./pocketStage";
import type { InputName } from "./pocketStage";

/** The opacity a named group is painted with, 0 without paint. */
function _getGroupOpacity({
  markup,
  name,
}: Readonly<{ markup: string; name: string }>): number {
  const tag = markup.match(new RegExp(`<g[^>]*${name}=[^>]*>`))?.[0];
  assert.ok(tag, name);
  return Number(tag.match(/ opacity="([^"]*)"/)?.[1] ?? 1);
}

testUnderEveryTheme(
  "the model seats in an empty socket on f32",
  (themeName) => {
    getNames(themeName).forEach((name) => {
      const input = INPUTS[name];
      const read = (frame: number) => {
        const { ink } = readFrame({ frame, input, themeName });
        return {
          model: getInkWithData({ ink, name: "data-cartridge-installation" }),
          socket: getInkWithData({ ink, name: "data-model-socket" }),
        };
      };
      [12, 19, 20].forEach((frame) => {
        const { model, socket } = read(frame);
        assert.deepEqual(model, [], `${name} f${frame}: model is early`);
        assert.ok(socket.length > 0);
      });
      const frames = Array.from({ length: 13 }, (_, step) => {
        return read(21 + step);
      });
      assert.ok(getOpacity(frames[0].model) >= VISIBLE_OPACITY, `${name}: f21`);
      const tops = frames.map(({ model }) => {
        return getUnion(model)!.top;
      });
      tops.slice(1).forEach((top, index) => {
        assert.ok(top >= tops[index] - 1.5, `${name}: rises`);
      });
      // On its way until its seat, whatever the theme's tempo.
      assert.ok(tops[11] - tops[10] > 1, `${name}: seated before f32`);
      assert.ok(tops[1] - tops[0] > 1, `${name}: waits after f21`);
      const { model, socket } = frames[11];
      assert.ok(getOpacity(model) > 0.999, `${name}: faint at f32`);
      assert.ok(isInside(getUnion(model)!, getUnion(socket)!), name);
      assert.deepEqual(getUnion(frames[12].model), getUnion(model), name);
    });
  },
);

testUnderEveryTheme(
  "instruction and response each come in whole and in turn",
  (themeName) => {
    getNames(themeName).forEach((name) => {
      const input = INPUTS[name];
      const read = (frame: number) => {
        const { markup } = readFrame({ frame, input, themeName });
        return ["data-instruction", "data-response-writing"].map((group) => {
          return _getGroupOpacity({ markup, name: group });
        });
      };
      [0, 20, 32].forEach((frame) => {
        assert.deepEqual(read(frame), [0, 0], `${name} f${frame}`);
      });
      assert.ok(read(33)[0] >= VISIBLE_OPACITY, `${name}: no text at f33`);
      [42, 60, 84, 90].forEach((frame) => {
        assert.deepEqual(read(frame), [1, 0], `${name} f${frame}`);
      });
      assert.ok(read(91)[1] >= VISIBLE_OPACITY, `${name}: no text at f91`);
      [
        { group: 0, from: 32, to: 42 },
        { group: 1, from: 90, to: 103 },
      ].forEach(({ group, from, to }) => {
        const fade = Array.from({ length: to - from + 1 }, (_, step) => {
          return read(from + step)[group];
        });
        fade.slice(1).forEach((opacity, index) => {
          const place = `${name} ${group} f${from + index + 1}`;
          assert.ok(opacity > fade[index], `${place}: stands still`);
        });
        assert.ok(fade.at(-2)! < 0.99, `${name} ${group}: whole at f${to - 1}`);
      });
      [103, 150].forEach((frame) => {
        assert.deepEqual(read(frame), [1, 1], `${name} f${frame}`);
      });
    });
  },
);

/** The settled model, and the areas for the instruction and the response. */
const CARDS = {
  model: { left: 202, top: 130, right: 758, bottom: 202 },
  instruction: { left: 202, top: 228, right: 758, bottom: 322 },
  response: { left: 202, top: 336, right: 758, bottom: 478 },
};

testUnderEveryTheme("every word stays on its own card", (themeName) => {
  getNames(themeName).forEach((name) => {
    const { input, model, response, showLabels } = INPUTS[name];
    if (!showLabels) {
      return;
    }
    const { texts } = readFrame({
      frame: 150,
      input: INPUTS[name],
      themeName,
    });
    const cards = [
      { box: CARDS.model, words: [model.label, model.detail] },
      { box: CARDS.instruction, words: [input.label, input.text] },
      { box: CARDS.response, words: [response.label, ...response.lines] },
    ];
    cards.forEach(({ box, words }) => {
      words.filter(Boolean).forEach((word) => {
        assert.ok(
          texts.some((text) => {
            return text.label === word && isInside(text, box);
          }),
          `${name}: ${word}`,
        );
      });
    });
  });
});

testUnderEveryTheme("no line runs through a word", (themeName) => {
  const { color } = getTheme(themeName).semantic;
  const fills = [color.elevated, color.ground, color.surface];
  getNames(themeName).forEach((name) => {
    const input = INPUTS[name];
    [42, 72, 90, 91, 150].forEach((frame) => {
      const { texts, ink } = readFrame({ frame, input, themeName });
      const lines = ink.filter((mark) => {
        return !fills.includes(mark.color) && mark.opacity > 0;
      });
      texts.forEach((text) => {
        lines.forEach((line) => {
          assert.ok(
            !isOverlapping(text, line),
            `${name} f${frame}: ${text.label} ${JSON.stringify([text, line])}`,
          );
        });
      });
    });
  });
});

/** Every authored word of the response, as it is painted. */
function _getAnswer(name: InputName): string[] {
  const { response, showLabels } = INPUTS[name];
  return showLabels ? [response.label, ...response.lines] : [];
}

testUnderEveryTheme(
  "the response opens where the pulse arrives, and holds",
  (themeName) => {
    getNames(themeName).forEach((name) => {
      const input = INPUTS[name];
      const read = (frame: number) => {
        const frameRead = readFrame({ frame, input, themeName });
        const { ink, texts } = frameRead;
        const card = getInkWithData({ ink, name: "data-internal-response" });
        const border = card.filter(({ color }) => {
          return color === "#51a7ff";
        });
        return { ...frameRead, border: getUnion(border), texts };
      };
      [60, 83, 84].forEach((frame) => {
        assert.equal(read(frame).border, undefined, `${name} f${frame}`);
      });
      const heights = [85, 86, 87, 88, 89, 90].map((frame) => {
        const { border } = read(frame);
        assert.ok(border, `${name} f${frame}: no border`);
        assert.ok(
          Math.abs((border.top + border.bottom) / 2 - 407) <= 3,
          `${name} f${frame}: opens away from the port`,
        );
        return border.bottom - border.top;
      });
      heights.slice(1).forEach((height, index) => {
        assert.ok(height >= heights[index] - 3, `${name}: closes again`);
      });
      const whole = heights.at(-1)!;
      assert.ok(whole >= 142 && whole <= 147, `${name}: ${whole}`);
      const settled = read(103);
      const labels = settled.texts.map(({ label }) => {
        return label;
      });
      _getAnswer(name).forEach((word) => {
        assert.ok(labels.includes(word), `${name}: ${word}`);
      });
      assert.equal(labels.length > 0, input.showLabels);
      [103.25, 139.5, 150, 168, 179].forEach((frame) => {
        assert.equal(read(frame).markup, settled.markup, `${name} f${frame}`);
      });
    });
  },
);

test("the cartridge fades in at the theme's tempo, and is whole when seated", () => {
  const [slow, usual, fast] = ["slow-tempo", "classic", "fast-tempo"].map(
    (themeName) => {
      return Array.from({ length: 12 }, (_, index) => {
        const frame = 21 + index;
        const { ink } = readFrame({ frame, input: INPUTS.default, themeName });
        return getOpacity(
          getInkWithData({ ink, name: "data-cartridge-installation" }),
        );
      });
    },
  );
  assert.ok(slow[3] < usual[3], `f24: ${slow[3]} is not behind ${usual[3]}`);
  assert.ok(usual[3] < fast[3], `f24: ${usual[3]} is not behind ${fast[3]}`);
  [slow, usual, fast].forEach((fade) => {
    assert.ok(fade[11] > 0.999, `f32: ${fade[11]}`);
  });
});
