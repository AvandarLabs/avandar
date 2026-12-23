/** Lines, names and rooms stay readable and apart under every theme. */
import assert from "node:assert/strict";
import test from "node:test";
import { mountSessionInDom } from "../../VaccinationSessionBalance/__tests__/VaccinationSessionBalance.test/mountSessionInDom";
import { assertFollowsSentinelTheme } from "./assertFollowsSentinelTheme";
import { assertWordsStayClear } from "./assertWordsStayClear";
import {
  draw,
  getInkByData,
  getTheme,
  INPUTS,
  makeElement,
  readFrame,
  themeNames,
  type InputName,
} from "./conversationStage";
import { getLetterBoxFromDrawnText } from "./getLetterBoxFromDrawnText";
import { getPaintedContrast } from "./getPaintedContrast";
import {
  getUnion,
  isInside,
  isOverlapping,
  type Box,
  type Ink,
} from "./getPaintedInkFromMarkup";

const SEATS = [
  { speech: "request", x: 220 },
  { speech: "acknowledgement", x: 460 },
] as const;
const ROOM_NAMES = ["meeting", "waiting"] as const;
const INPUT_NAMES = Object.keys(INPUTS) as InputName[];

/** Whether all four corners of a box are inside a bubble's rounded ones. */
function _isInsideCorners({
  box,
  bubble,
  markup,
  speech,
}: Readonly<{
  box: Box;
  bubble: Box;
  markup: string;
  speech: string;
}>): boolean {
  // The outline starts where the upper left corner ends.
  const start = markup.match(
    new RegExp(`data-speech="${speech}".*? d="M\\s*([-\\d.]+)`),
  );
  const radius = Number(start?.[1]) - bubble.left;
  const [dx, dy] = [
    Math.min(box.left - bubble.left, bubble.right - box.right),
    box.top - bubble.top,
  ];
  return (
    dx >= radius ||
    dy >= radius ||
    Math.hypot(radius - dx, radius - dy) <= radius
  );
}

function _assertBubblesOverSpeakers({
  name,
  themeName,
}: Readonly<{ name: InputName; themeName: string }>): void {
  const input = INPUTS[name];
  const { ink, texts, markup } = readFrame({ frame: 150, input, themeName });
  const said = {
    request: input.requestLabel,
    acknowledgement: input.copy.acknowledgement,
  };
  SEATS.forEach(({ speech, x }) => {
    const message = `${name}: ${speech}`;
    const bubble = getUnion(
      getInkByData({ ink, name: "data-speech", value: speech }),
    );
    assert.ok(bubble, `${message} has no bubble`);
    const speaker = getUnion(
      getInkByData({ ink, name: "data-person" }).filter(({ left }) => {
        return Math.abs(left - x) < 40;
      }),
    )!;
    assert.ok(bubble.left < x - 4 && bubble.right > x + 4, message);
    assert.ok(bubble.bottom < speaker.top, message);
    const text = texts.find(({ label, top }) => {
      return label === said[speech] && top > bubble.top;
    });
    assert.ok(text, `${message} is not in its bubble`);
    const box = getLetterBoxFromDrawnText(text);
    assert.ok(isInside(box, bubble), message);
    assert.ok(
      _isInsideCorners({ box, bubble, markup, speech }),
      `${message} is cut by a corner`,
    );
  });
}

/** Everything drawn that a text must not touch. Its own bubble may hold it. */
function _getObstacles({
  ink,
  letters,
}: Readonly<{ ink: readonly Ink[]; letters: Box }>): Box[] {
  const bubbles = SEATS.flatMap(({ speech }) => {
    const bubble = getUnion(
      getInkByData({ ink, name: "data-speech", value: speech }),
    );
    return bubble && !isInside(letters, bubble) ? [bubble] : [];
  });
  return [
    ...[
      "data-person",
      "data-furniture",
      "data-room",
      "data-private-room",
      "data-partition",
    ].flatMap((name) => {
      return getInkByData({ ink, name });
    }),
    ...bubbles,
  ];
}

themeNames.forEach((themeName) => {
  test(`each line stands in a bubble over its speaker under ${themeName}`, () => {
    INPUT_NAMES.forEach((name) => {
      _assertBubblesOverSpeakers({ name, themeName });
    });
  });

  test(`no label runs into another, a bubble or a person under ${themeName}`, () => {
    INPUT_NAMES.forEach((name) => {
      [20, 60, 100, 150].forEach((frame) => {
        const { ink, texts } = readFrame({
          frame,
          input: INPUTS[name],
          themeName,
        });
        assertWordsStayClear({
          texts,
          getObstacles: (letters) => {
            return _getObstacles({ ink, letters });
          },
          message: `${name} f${frame}`,
        });
      });
    });
  });
});

test("a door has a handle and swings, and a screen is a folded panel", () => {
  const [door, screen] = (["door", "default"] as const).map((name) => {
    return [87, 98, 112].map((frame) => {
      return readFrame({ frame, input: INPUTS[name] });
    });
  });
  // The door's leaf is there all along and turns: wide first, then tall.
  const [open, , closed] = door.map(({ separator }) => {
    return separator!;
  });
  assert.ok(open.right - open.left > 5 * (open.bottom - open.top));
  assert.ok(closed.bottom - closed.top > 5 * (closed.right - closed.left));
  door.forEach(({ markup }) => {
    assert.match(markup, /data-door-handle/);
  });
  // The screen only exists once it is drawn across, and grows in place.
  assert.equal(screen[0].separator, undefined);
  assert.ok(screen[1].separator!.bottom < screen[2].separator!.bottom);
  screen.forEach(({ markup }) => {
    assert.doesNotMatch(markup, /data-door-handle/);
  });
  assert.match(screen[2].markup, /data-screen-folds/);
});

test("the supporter stays in full view on the far side of the screen", () => {
  const { supporter, ink, markup } = readFrame({
    frame: 150,
    input: INPUTS.default,
  });
  assert.match(markup, /data-person="s" data-space="waiting" opacity="1"/);
  const partition = getInkByData({ ink, name: "data-partition" });
  partition.forEach((part) => {
    assert.ok(!isOverlapping(part, supporter!));
  });
});

test("long lines keep their size when they fit and shrink only when not", () => {
  const getSize = (name: InputName): number | undefined => {
    const { requestLabel } = INPUTS[name];
    return readFrame({ frame: 150, input: INPUTS[name] }).texts.find(
      ({ label }) => {
        return label === requestLabel;
      },
    )?.fontSize;
  };
  assert.equal(getSize("default"), 16);
  assert.equal(getSize("dense"), 16);
  assert.ok(getSize("loose")! < 16);
});

/** How well a room's title can be read on one frame. */
function _getTitleContrast({
  room,
  frame,
  themeName,
}: Readonly<{
  room: (typeof ROOM_NAMES)[number];
  frame: number;
  themeName: string;
}>): number {
  const { texts } = readFrame({ frame, input: INPUTS.default, themeName });
  const title = texts.find(({ label }) => {
    return label === INPUTS.default.roomLabels[room];
  })!;
  return getPaintedContrast({
    ...title.lines[0],
    ground: getTheme(themeName).semantic.color.ground,
  });
}

[
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
  "bright-muted",
].forEach((themeName) => {
  ROOM_NAMES.forEach((room) => {
    test(`the ${room} room's title is quiet but readable until its state is reached under ${themeName}`, () => {
      const cue = room === "waiting" ? 88 : 112;
      const [first, before, after, last] = [0, cue - 1, cue, 167].map(
        (frame) => {
          return _getTitleContrast({ room, frame, themeName });
        },
      );
      assert.equal(first, before);
      assert.ok(before < after, `${before} before, ${after} after`);
      assert.equal(after, last);
      assert.ok(before >= 4.5, `${before}`);
    });
  });
});

[
  { name: "default" as const, mark: "data-screen-folds" },
  { name: "door" as const, mark: "data-door-handle" },
].forEach(({ name, mark }) => {
  test(`speech, walk and closing take every value from the theme with input ${name}`, () => {
    assertFollowsSentinelTheme({
      request: { preset: "private-case-conversation", input: INPUTS[name] },
      frames: [15, 28, 37, 50, 65, 80, 92, 100, 130],
      marks: [mark, 'data-speech="request"', 'data-speech="acknowledgement"'],
    });
  });
});

test("seeking in one mounted picture draws what a fresh one does", async (context) => {
  const seek = [
    0, 14, 32, 60.5, 83, 90, 112, 179, 100.25, 88, 70, 43, 25, 13, 111, 24, 150,
    5,
  ];
  const mounted = mountSessionInDom(context);
  const names = ["default", "door-hidden"] as const;
  await names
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

test("the order of the people changes nothing but the order they are drawn in", () => {
  const reversed = {
    ...INPUTS.default,
    people: [...INPUTS.default.people].reverse(),
  };
  [20, 70, 150].forEach((frame) => {
    const getPlaces = (input: typeof reversed) => {
      const markup = draw({ frame, input });
      return [...markup.matchAll(/data-person-anchor="[^>]*>/g)]
        .map(([anchor]) => {
          return anchor;
        })
        .sort();
    };
    assert.deepEqual(getPlaces(reversed), getPlaces(INPUTS.default));
  });
});
