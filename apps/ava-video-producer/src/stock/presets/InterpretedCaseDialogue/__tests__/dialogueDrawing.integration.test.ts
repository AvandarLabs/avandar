/** Cards, links, people and words stay apart and readable in every theme. */
import assert from "node:assert/strict";
import test from "node:test";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { assertWordsStayClear } from "../../PrivateCaseConversation/__tests__/assertWordsStayClear";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  getDistance,
  getUnion,
  isInside,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { mountSessionInDom } from "../../VaccinationSessionBalance/__tests__/VaccinationSessionBalance.test/mountSessionInDom";
import {
  draw,
  getInputNames,
  INPUTS,
  makeElement,
  readFrame,
  themeNames,
  type DialogueFrame,
} from "./dialogueStage";

/** Frames with an arm raised, and the final hold. */
const FRAMES = [30, 50, 86, 106, 150];
const CLEARANCE = 12;

function _getCardBoxes({ cards }: Readonly<DialogueFrame>): Box[] {
  return cards.flatMap(({ box }) => {
    return box ? [box] : [];
  });
}

/** One turn's link from the original to its interpretation. */
function _getLink({
  ink,
  turn,
}: Readonly<{ ink: readonly Ink[]; turn: number }>): Box | undefined {
  return getUnion(
    ink.filter(({ data }) => {
      return data["data-card-link"] === String(turn);
    }),
  );
}

function _assertCardsClearOfPeople({
  drawn,
  message,
}: Readonly<{ drawn: DialogueFrame; message: string }>): void {
  const names = drawn.texts
    .filter(({ top, label }) => {
      return top > 480 && label.trim();
    })
    .map(getLetterBoxFromDrawnText);
  _getCardBoxes(drawn).forEach((card) => {
    [...drawn.scenery, ...names].forEach((box) => {
      const distance = getDistance(card, box);
      assert.ok(distance >= CLEARANCE, `${message}: ${distance}`);
    });
  });
}

function _assertLinksBetweenCards({
  drawn,
  message,
}: Readonly<{ drawn: DialogueFrame; message: string }>): void {
  const boxes = _getCardBoxes(drawn);
  [0, 1].forEach((turn) => {
    const link = _getLink({ ink: drawn.ink, turn });
    assert.ok(link, `${message}: turn ${turn} has no link`);
    const pair = getUnion(boxes.slice(turn * 2, turn * 2 + 2))!;
    assert.ok(isInside(link, pair), `${message}: turn ${turn}`);
    boxes.forEach((box) => {
      const distance = getDistance(link, box);
      assert.ok(distance > 1, `${message}: turn ${turn} at ${distance}`);
    });
  });
}

themeNames.forEach((themeName) => {
  test(`cards keep 12 units from the people and their names under ${themeName}`, () => {
    getInputNames(themeName).forEach((name) => {
      FRAMES.forEach((frame) => {
        _assertCardsClearOfPeople({
          drawn: readFrame({ frame, input: INPUTS[name], themeName }),
          message: `${name} f${frame}`,
        });
      });
    });
  });

  test(`no words run into anything under ${themeName}`, () => {
    getInputNames(themeName).forEach((name) => {
      // With the first link on its way, and with everything drawn.
      [50, 150].forEach((frame) => {
        const input = INPUTS[name];
        const { ink, texts } = readFrame({ frame, input, themeName });
        assertWordsStayClear({
          texts,
          getObstacles: (letters) => {
            // The fill of a card is what its own words stand on.
            return ink.filter((box) => {
              return !isInside(letters, box);
            });
          },
          message: `${name} f${frame}`,
        });
      });
    });
  });
});

themeNames.forEach((themeName) => {
  test(`every card shows its speaker, language and words under ${themeName}`, () => {
    const { cards } = readFrame({
      frame: 124,
      input: INPUTS.default,
      themeName,
    });
    cards.forEach(({ labels, speaker, role }) => {
      const { people, turns } = INPUTS.default;
      const turn = turns[speaker === "participant" ? 0 : 1];
      assert.equal(labels.length, 3);
      assert.equal(labels[0], people[speaker]);
      assert.equal(
        labels[2],
        role === "original" ? turn.originalText : turn.interpretedText,
      );
    });
  });
});

themeNames.forEach((themeName) => {
  test(`each link stays between its own two cards under ${themeName}`, () => {
    (["default", "changed"] as const).forEach((name) => {
      _assertLinksBetweenCards({
        drawn: readFrame({ frame: 150, input: INPUTS[name], themeName }),
        message: name,
      });
    });
  });

  test(`the finished picture holds still from f124 under ${themeName}`, () => {
    (["default", "changed"] as const).forEach((name) => {
      const input = INPUTS[name];
      const settled = draw({ frame: 124, input, themeName });
      [130, 149, 167, 179].forEach((frame) => {
        assert.equal(draw({ frame, input, themeName }), settled);
      });
    });
  });
});

/** What is drawn inside every mark of one role. */
function _getMarks({
  markup,
  role,
}: Readonly<{ markup: string; role: string }>): string[] {
  return [
    ...markup.matchAll(
      new RegExp(`<g data-role-mark="${role}"[^>]*>(.*?)</g>`, "g"),
    ),
  ].map(([, shape]) => {
    return shape;
  });
}

(
  [
    "default",
    "changed",
    "equal",
    "equal-stacked",
    "blank",
    "blank-stacked",
  ] as const
).forEach((name) => {
  test(`a shape tells the roles apart in the key and on each card with input ${name}`, () => {
    const { markup } = readFrame({ frame: 124, input: INPUTS[name] });
    const originals = _getMarks({ markup, role: "original" });
    const echoes = _getMarks({ markup, role: "interpreted" });
    [originals, echoes].forEach((marks) => {
      assert.equal(marks.length, 3);
      assert.equal(new Set(marks).size, 1);
    });
    assert.notEqual(originals[0], echoes[0]);
  });
});

test("the participant and the worker face each other", () => {
  const { scenery } = readFrame({ frame: 20, input: INPUTS.default });
  // Knees and feet are on the side a person faces.
  const [participant, worker] = [210, 750].map((x) => {
    const { left, right } = getUnion(
      scenery.filter((part) => {
        return part.left > x - 40 && part.right < x + 40 && part.top > 490;
      }),
    )!;
    return { left: x - left, right: right - x };
  });
  assert.ok(participant.right > participant.left);
  assert.ok(worker.left > worker.right);
});

test("a link grows out of the original with its interpretation and no earlier", () => {
  [
    { turn: 0, cue: 44 },
    { turn: 1, cue: 100 },
  ].forEach(({ turn, cue }) => {
    const [before, start, middle, end] = [cue, cue + 1, cue + 5, 150].map(
      (frame) => {
        const { ink } = readFrame({ frame, input: INPUTS.default });
        return _getLink({ ink, turn });
      },
    );
    assert.equal(before, undefined);
    assert.ok(start && middle && end);
    assert.ok(start.right < middle.right && middle.right < end.right);
    // Up to the width of its line.
    assert.ok(Math.abs(start.left - end.left) < 2);
  });
});

test("a link is a solid line and never looks like the dashed sightline", () => {
  const { markup } = readFrame({ frame: 150, input: INPUTS.default });
  const links = markup.match(/<g data-card-link="\d"[^>]*>.*?<\/g>/g) ?? [];
  assert.equal(links.length, 2);
  links.forEach((link) => {
    assert.doesNotMatch(link, /stroke-dasharray/);
  });
  assert.match(
    markup,
    /data-sightline=""[^>]*stroke-dasharray|stroke-dasharray[^>]*data-sightline=""/,
  );
});

test("hiding the sightline changes nothing else", () => {
  const [shown, hidden] = [true, false].map((showSightlines) => {
    return readFrame({
      frame: 150,
      input: { ...INPUTS.default, showSightlines },
    });
  });
  const rest = shown.ink.filter(({ data }) => {
    return !("data-sightline" in data);
  });
  assert.ok(rest.length < shown.ink.length);
  assert.deepEqual(hidden.ink, rest);
  assert.deepEqual(hidden.cards, shown.cards);
});

test("words keep their size and, with room, the theme's distance of lines", () => {
  const input = INPUTS.dense;
  const original = { label: input.turns[0].originalText, fontSize: 14 };
  const echo = { label: input.turns[0].interpretedText, fontSize: 12 };
  [
    { ...original, themeName: "classic", lineHeight: 1.3 },
    { ...original, themeName: "data-line-height-2.4", lineHeight: 2.4 },
    { ...echo, themeName: "classic", lineHeight: 1.3 },
    { ...echo, themeName: "data-line-height-3.5", lineHeight: 3.5 },
  ].forEach(({ label, fontSize, themeName, lineHeight }) => {
    const { texts } = readFrame({ frame: 150, input, themeName });
    const text = texts.find((drawn) => {
      return drawn.label === label && drawn.fontSize === fontSize;
    });
    assert.ok(text, `no words at ${fontSize}`);
    const [first, second] = text.lines.map(({ baselineY }) => {
      return baselineY!;
    });
    const distance = (second - first) / fontSize;
    assert.ok(Math.abs(distance - lineHeight) < 1e-6, `${distance}`);
  });
});

test("the longest names and languages stay on one line in every card", () => {
  const { people, languages } = INPUTS.dense;
  const { texts } = readFrame({ frame: 150, input: INPUTS.dense });
  const names = texts.filter(({ label, top }) => {
    return [people.worker, languages.worker].includes(label) && top < 480;
  });
  assert.equal(names.length, 8);
  names.forEach(({ lines }) => {
    assert.equal(lines.length, 1);
  });
});

test("cards, links and raised arms take every value from the theme", () => {
  (["default", "changed"] as const).forEach((name) => {
    assertFollowsSentinelTheme({
      request: { preset: "interpreted-case-dialogue", input: INPUTS[name] },
      frames: [28, 32, 48, 52, 84, 88, 104, 108, 130],
      marks: [
        'data-gesture="participant"',
        'data-gesture="interpreter"',
        'data-gesture="worker"',
        "data-card-link",
      ],
    });
  });
});

test("seeking in one mounted picture draws what a fresh one does", async (context) => {
  const seek = [
    0, 24, 25.5, 44, 60, 80, 99, 101.25, 124, 179, 90.25, 46, 43, 23, 5, 150,
    30,
  ];
  const mounted = mountSessionInDom(context);
  await (["default", "changed"] as const)
    .flatMap((name) => {
      return seek.map((frame) => {
        return { name, frame };
      });
    })
    .reduce(async (previous, { name, frame }) => {
      await previous;
      const element = makeElement({ frame, input: INPUTS[name] });
      assert.equal(
        await mounted.draw(element),
        await mounted.drawFresh(element),
        `${name} f${frame}`,
      );
    }, Promise.resolve());
});
