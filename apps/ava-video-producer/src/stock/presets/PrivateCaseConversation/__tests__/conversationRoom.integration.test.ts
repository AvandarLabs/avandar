/** The supporter is out before the room closes, and only then talk goes on. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  draw,
  getInkByData,
  getMotion,
  INPUTS,
  OPENING,
  readFrame,
  themeNames,
  WAITING_X,
  type ConversationFrame,
  type ConversationInput,
  type InputName,
} from "./conversationStage";
import { getUnion, isOverlapping } from "./getPaintedInkFromMarkup";
import { getQuarterFrames } from "./makePresetStage";

const PARTITIONS = ["default", "door"] as const satisfies InputName[];
/** Built-in themes and every extreme that changes motion or line weight. */
const MOTION_THEMES = themeNames.filter((name) => {
  return !/line-height|loop-fade|corners/.test(name);
});

function _hasText({
  frame,
  text,
  themeName,
}: Readonly<{ frame: number; text: string; themeName?: string }>): boolean {
  return readFrame({ frame, input: INPUTS.default, themeName }).texts.some(
    ({ label }) => {
      return label === text;
    },
  );
}

const { requestLabel, copy } = INPUTS.default;
themeNames.forEach((themeName) => {
  test(`each line is said on its own cue under ${themeName}`, () => {
    [
      { text: requestLabel, cue: 14 },
      { text: copy.acknowledgement, cue: 25 },
      { text: copy.hold, cue: 112 },
    ].forEach(({ text, cue }) => {
      assert.ok(!_hasText({ frame: cue - 1, text, themeName }), text);
      assert.ok(_hasText({ frame: cue, text, themeName }), text);
      assert.ok(_hasText({ frame: 167, text, themeName }), text);
    });
  });
});

test("the continuation can be read in full for at least 54 frames", () => {
  const getOpacity = (frame: number): number => {
    const markup = draw({ frame, input: INPUTS.default });
    const group = markup.match(/<g data-continuation[^>]*opacity="([^"]*)"/);
    return Number(group?.[1] ?? 0);
  };
  const { loopEnvelope } = getMotion("classic");
  const readable = Array.from({ length: 180 }, (_, frame) => {
    return frame;
  }).filter((frame) => {
    return getOpacity(frame) === 1 && loopEnvelope(frame, 180) === 1;
  });
  assert.ok(readable.length >= 54, `${readable.length} frames`);
});

test("the supporter stands, crosses, sits and is shut out on the cues", () => {
  const getFrame = (frame: number) => {
    return readFrame({ frame, input: INPUTS.default });
  };
  const seated = getFrame(31).supporter;
  assert.deepEqual(getFrame(0).supporter, seated);
  assert.ok(getFrame(32).supporter!.top < seated!.top);
  assert.equal(getFrame(43).supporterX, 330);
  assert.ok(getFrame(44).supporterX > 330);
  assert.ok(getFrame(82).supporterX < WAITING_X);
  assert.equal(getFrame(83).supporterX, WAITING_X);
  assert.ok(getFrame(84).supporter!.top > getFrame(83).supporter!.top);
  assert.equal(getFrame(87).supporter!.top, seated!.top);
  assert.equal(getFrame(87).blocked, undefined);
  assert.ok(getFrame(88).blocked);
  assert.doesNotMatch(getFrame(108).markup, /data-closed="true"/);
  assert.match(getFrame(109).markup, /data-closed="true"/);
});

/** The parts of a frame the doorway is judged by. */
type Passage = Pick<
  ConversationFrame,
  "blocked" | "separator" | "supporter" | "supporterX"
> & { frame: number };

function _drawPassage({
  input,
  themeName,
}: Readonly<{ input: ConversationInput; themeName: string }>): Passage[] {
  return getQuarterFrames({ from: 32, to: 112 }).map((frame) => {
    const { blocked, separator, supporter, supporterX } = readFrame({
      frame,
      input,
      themeName,
    });
    return { frame, blocked, separator, supporter, supporterX };
  });
}

MOTION_THEMES.forEach((themeName) => {
  PARTITIONS.forEach((name) => {
    const { partition } = INPUTS[name];
    test(`no ${partition} is in the opening while the supporter can still meet it under ${themeName}`, () => {
      const passage = _drawPassage({ input: INPUTS[name], themeName });
      const closingAt = passage.findIndex(({ blocked }) => {
        return blocked !== undefined;
      });
      assert.ok(closingAt > 0, "the partition never closes");
      assert.ok(passage[closingAt].frame > 80);
      const isInDoorway = ({ supporter }: Passage) => {
        return isOverlapping(supporter!, OPENING);
      };
      assert.ok(passage.some(isInDoorway), "the supporter never leaves");
      // Seated for good: no limb swings back while the partition moves.
      const resting = passage[passage.length - 1].supporter;
      passage.slice(closingAt).forEach((moment) => {
        assert.ok(!isInDoorway(moment), `f${moment.frame}`);
        assert.deepEqual(moment.supporter, resting, `f${moment.frame}`);
      });
      passage.forEach(({ frame, separator, supporter, supporterX }, index) => {
        // A door also needs the floor it swings over.
        assert.ok(
          !separator || !isOverlapping(separator, supporter!),
          `f${frame}`,
        );
        // The supporter only ever walks toward the waiting chair.
        assert.ok(
          index === 0 || supporterX >= passage[index - 1].supporterX,
          `f${frame}`,
        );
        assert.ok(supporterX <= WAITING_X, `f${frame}: x ${supporterX}`);
      });
      assert.equal(passage[(84 - 32) * 4].supporterX, WAITING_X);
    });

    test(`the ${partition} fills the opening by f112 and stays there under ${themeName}`, () => {
      const input = INPUTS[name];
      const { blocked, markup } = readFrame({ frame: 112, input, themeName });
      assert.match(markup, /data-closed="true"/);
      assert.ok(blocked!.top <= OPENING.top + 1, JSON.stringify(blocked));
      assert.ok(blocked!.bottom >= OPENING.bottom - 1);
      const settled = draw({ frame: 115, input, themeName });
      [130, 150, 167, 179].forEach((frame) => {
        assert.equal(draw({ frame, input, themeName }), settled);
      });
    });
  });
});

(["screen-hidden", "door-hidden"] as const).forEach((name) => {
  ["classic", "slow-tempo", "slow-overshoot", "fast-tempo"].forEach(
    (themeName) => {
      test(`a supporter who is not to be shown still walks out whole under ${themeName} (${name})`, () => {
        const input = INPUTS[name];
        const getOpacity = (frame: number): number => {
          const { ink } = readFrame({ frame, input, themeName });
          const own = getInkByData({ ink, name: "data-person", value: "s" });
          return Math.max(
            0,
            ...own.map(({ opacity }) => {
              return opacity;
            }),
          );
        };
        const closingAt = getQuarterFrames({ from: 32, to: 112 }).find(
          (frame) => {
            return readFrame({ frame, input, themeName }).blocked;
          },
        )!;
        getQuarterFrames({ from: 0, to: closingAt - 0.25 }).forEach((frame) => {
          assert.equal(getOpacity(frame), 1, `f${frame}`);
        });
        assert.equal(getOpacity(112), 0);
        const left = readFrame({ frame: 112, input, themeName });
        const shown = new Set(
          getInkByData({ ink: left.ink, name: "data-person" }).map(
            ({ data }) => {
              return data["data-person"];
            },
          ),
        );
        assert.equal(shown.size, 2);
        assert.ok(
          !left.texts.some(({ label }) => {
            return label === input.roomLabels.waiting;
          }),
        );
      });
    },
  );
});

test("only the participant and the worker are in the meeting room at f112", () => {
  const { ink } = readFrame({ frame: 112, input: INPUTS.default });
  const room = getUnion(
    getInkByData({ ink, name: "data-room", value: "meeting" }),
  )!;
  const inside = ["p", "w", "s"].filter((id) => {
    const person = getUnion(
      getInkByData({ ink, name: "data-person", value: id }),
    )!;
    return isOverlapping(person, room);
  });
  assert.deepEqual(inside, ["p", "w"]);
});
