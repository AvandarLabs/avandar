/** The order of the steps: model, instruction, computation, response. */
import assert from "node:assert/strict";
import {
  getUnion,
  isInside,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getInkWithData,
  getOpacity,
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
  "the model seats in an empty socket by f32",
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
      // Moving until its seat, unless the theme's tempo gets it there sooner.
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
      const fade = Array.from({ length: 14 }, (_, step) => {
        return read(90 + step)[1];
      });
      fade.slice(1).forEach((opacity, index) => {
        assert.ok(opacity >= fade[index], `${name}: fades out again`);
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
