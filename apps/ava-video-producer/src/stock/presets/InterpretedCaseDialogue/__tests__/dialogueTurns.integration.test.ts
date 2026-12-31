/** Who says what, when, and on which side, under every theme's motion. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq, valNotEq } from "@avandar/utils";
import { getUnion } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  INPUT_NAMES,
  getMotion,
  INPUTS,
  PARTS,
  readFrame,
  themeNames,
  type Actor,
  type InputName,
  type Part,
} from "./dialogueStage";

const MOTION_THEMES = themeNames.filter((name) => {
  return !/line-height|lines|studio|avandar|corners|tracking/.test(name);
});

/** The least of a card that can be told from the empty ground. */
const VISIBLE_OPACITY = 0.15;

function _isMounted({
  markup,
  part: { role, speaker },
}: Readonly<{ markup: string; part: Part }>): boolean {
  return markup.includes(`data-wording="${role}" data-speaker="${speaker}"`);
}

function _assertCardOnCue({
  part,
  name,
  themeName,
}: Readonly<{ part: Part; name: InputName; themeName: string }>): void {
  const read = (frame: number) => {
    const { markup, cards } = readFrame({
      frame,
      input: INPUTS[name],
      themeName,
    });
    const { opacity } = cards[PARTS.indexOf(part)];
    return { isMounted: _isMounted({ markup, part }), opacity };
  };
  const message = `${name}: ${part.speaker} ${part.role}`;
  const { cue, end } = part;
  assert.equal(read(cue - 0.25).isMounted, false, `${message} is early`);
  assert.deepEqual(read(cue), { isMounted: true, opacity: 0 }, message);
  const first = read(cue + 1).opacity;
  assert.ok(first >= VISIBLE_OPACITY, `${message} is late: ${first}`);
  const shown = getQuarterFrames({ from: cue, to: end }).map((frame) => {
    return read(frame).opacity;
  });
  shown.slice(1).forEach((opacity, index) => {
    assert.ok(opacity >= shown[index], `${message} fades back`);
  });
  assert.equal(shown[shown.length - 1], 1, `${message} is not whole by ${end}`);
}

/** How much of a card is there, and of the link that comes with it. */
function _readArrival({
  part,
  frame,
  themeName,
}: Readonly<{ part: Part; frame: number; themeName: string }>): {
  opacity: number;
  link: string | undefined;
} {
  const { cards, markup } = readFrame({
    frame,
    input: INPUTS.default,
    themeName,
  });
  const turn = part.speaker === "participant" ? 0 : 1;
  const link = new RegExp(`<g data-card-link="${turn}">.*?</g>`);
  return {
    opacity: cards[PARTS.indexOf(part)].opacity,
    link: part.role === "original" ? undefined : markup.match(link)?.[0],
  };
}

MOTION_THEMES.forEach((themeName) => {
  test(`a link grows on every frame from its cue on under ${themeName}`, () => {
    PARTS.filter(propEq("role", "interpreted")).forEach(
      ({ speaker, cue, end }) => {
        const turn = speaker === "participant" ? "0" : "1";
        const tips = getQuarterFrames({ from: cue + 0.25, to: end }).map(
          (frame) => {
            const { ink } = readFrame({
              frame,
              input: INPUTS.default,
              themeName,
            });
            const link = ink.filter(({ data }) => {
              return data["data-card-link"] === turn;
            });
            return { frame, right: getUnion(link)?.right ?? 0 };
          },
        );
        const whole = tips[tips.length - 1].right;
        assert.ok(tips[0].right > 0, `${speaker}: no link after f${cue}`);
        tips.slice(1).forEach(({ frame, right }, index) => {
          const before = tips[index].right;
          assert.ok(right > before || before === whole, `waits at f${frame}`);
        });
      },
    );
  });
});

MOTION_THEMES.forEach((themeName) => {
  test(`each card is mounted on its cue and whole before the next under ${themeName}`, () => {
    PARTS.forEach((part) => {
      _assertCardOnCue({ part, name: "default", themeName });
    });
  });

  test(`a card appears and its link grows for as long as the theme reveals under ${themeName}`, () => {
    // The cue itself is still empty, and all is there before the next one.
    const length = Math.min(19, getMotion(themeName).reveal.duration);
    PARTS.forEach((part) => {
      const [before, whole, settled] = [
        part.cue + Math.max(0, length - 0.5),
        part.cue + Math.max(1, length),
        part.end,
      ].map((frame) => {
        return _readArrival({ part, frame, themeName });
      });
      const message = `${part.speaker} ${part.role}`;
      assert.deepEqual(whole, settled, `${message} arrives late`);
      assert.ok(before.opacity < 1, `${message} arrives early`);
      assert.equal(before.link === settled.link, part.role === "original");
    });
  });

  test(`only whoever is saying the new words gestures under ${themeName}`, () => {
    const getGesturing = (frame: number): Actor[] => {
      return readFrame({ frame, input: INPUTS.default, themeName }).gesturing;
    };
    PARTS.forEach(({ cue, end, actor }) => {
      assert.deepEqual(getGesturing(cue), [], `f${cue}`);
      [1, 4].forEach((later) => {
        assert.deepEqual(getGesturing(cue + later), [actor], `f${cue + later}`);
      });
      getQuarterFrames({ from: cue, to: end }).forEach((frame) => {
        const others = getGesturing(frame).filter(valNotEq(actor));
        assert.deepEqual(others, [], `f${frame}`);
      });
      assert.deepEqual(getGesturing(end), [], `f${end}`);
    });
    [0, 12, 23, 140, 179].forEach((frame) => {
      assert.deepEqual(getGesturing(frame), [], `f${frame}`);
    });
  });
});

/** What a card must say, from top to bottom. */
function _getWording({
  name,
  part: { speaker, role },
}: Readonly<{ name: InputName; part: Part }>): string[] {
  const { people, languages, turns } = INPUTS[name];
  const turn = turns[speaker === "participant" ? 0 : 1];
  const listener = speaker === "participant" ? "worker" : "participant";
  return role === "original"
    ? [people[speaker], languages[speaker], turn.originalText]
    : [people[speaker], languages[listener], turn.interpretedText];
}

INPUT_NAMES.forEach((name) => {
  test(`every card has its speaker, its language and its words with input ${name}`, () => {
    const { cards } = readFrame({ frame: 124, input: INPUTS[name] });
    cards.forEach(({ labels, box: _box, opacity: _opacity, ...part }) => {
      const visible = _getWording({ name, part }).filter(Boolean);
      assert.deepEqual(labels.filter(Boolean), visible);
    });
  });

  test(`originals and interpretations each keep their own place with input ${name}`, () => {
    const { cards } = readFrame({ frame: 124, input: INPUTS[name] });
    const [first, firstEcho, second, secondEcho] = cards.map(({ box }) => {
      assert.ok(box);
      return box;
    });
    if (INPUTS[name].bubbleLayout === "paired") {
      [
        [first, firstEcho],
        [second, secondEcho],
      ].forEach(([original, echo]) => {
        assert.ok(original.right < 480 && echo.left > 480);
        assert.ok(Math.abs(original.top - echo.top) < 6);
      });
      assert.ok(first.bottom < second.top);
      return;
    }
    [
      [first, firstEcho],
      [second, secondEcho],
    ].forEach(([original, echo]) => {
      assert.ok(original.bottom < echo.top);
      assert.ok(original.left <= echo.left && original.right >= echo.right);
    });
    assert.ok(first.right < 480 && second.left > 480);
    assert.equal(first.top, second.top);
  });
});

test("a theme that reveals in two frames has the first card whole at f26", () => {
  const [first] = readFrame({
    frame: 26,
    input: INPUTS.default,
    themeName: "reveal-in-2",
  }).cards;
  assert.equal(first.opacity, 1);
});

test("at f28 only the participant's own words are there and only they gesture", () => {
  const { cards, gesturing } = readFrame({ frame: 28, input: INPUTS.default });
  assert.deepEqual(
    cards.map(({ box }) => {
      return box !== undefined;
    }),
    [true, false, false, false],
  );
  assert.deepEqual(gesturing, ["participant"]);
});

test("at f83 the worker's words stand with the originals in the worker's language", () => {
  const { cards, gesturing } = readFrame({ frame: 83, input: INPUTS.default });
  const [first, , original, echo] = cards;
  assert.equal(original.box?.left, first.box?.left);
  assert.deepEqual(original.labels, [
    "Demo caseworker",
    "Demo language B",
    "Which morning works for you?",
  ]);
  assert.equal(echo.box, undefined);
  assert.deepEqual(gesturing, ["worker"]);
});
