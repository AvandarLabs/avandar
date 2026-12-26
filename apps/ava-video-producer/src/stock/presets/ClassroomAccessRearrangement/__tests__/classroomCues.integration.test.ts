import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { getPaintedInkFromMarkup } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  CLASSROOM_INPUT_NAMES,
  CLASSROOM_INPUTS,
  classroomStage,
  drawClassroom,
  getFocusId,
  getMarkedInk,
  getOpening,
  getTableCorners,
  listDesks,
  listDrawnTexts,
  listLearners,
  listStandings,
  listTexts,
  type Shot,
} from "./classroomStage";
import type { Input } from "../ClassroomAccessRearrangement.schema";

type Point = { x: number; y: number };
type Kind = Input["adaptations"][number]["kind"];

const { default: usual, wheeledFirstHorseshoe } = CLASSROOM_INPUTS;
const LOOP_FRAMES = 180;
/** The least time a settled room can be read before the loop fades out. */
const READING_FRAMES = 12;
/** The edge of the floor that everybody crosses. */
const ENTRANCE_Y = 240;
/** What a viewer reads as fully there. */
const READABLE = 0.9;

/** How strongly a text of a frame is painted, or 0 if it is not there. */
function _getTextOpacity({
  text,
  ...shot
}: Readonly<Shot & Readonly<{ text: string }>>): number {
  const drawn = listDrawnTexts(shot).find(({ label }) => {
    return label === text;
  });
  return drawn
    ? (drawn.lines[0].opacity ?? 1) * (drawn.lines[0].fillOpacity ?? 1)
    : 0;
}

function _getBoardTextSize({
  text,
  ...shot
}: Readonly<Shot & { text: string }>): number {
  const board = listDrawnTexts(shot).find(({ label }) => {
    return label === text;
  });
  assert.ok(board, `no board text on f${shot.frame}`);
  return board.bottom - board.top;
}

/** What an adaptation changes in the room, as painted on one frame. */
const CHANGED_PAINT: Record<Kind, (shot: Readonly<Shot>) => unknown> = {
  "clear-approach": (shot) => {
    return listDesks(drawClassroom(shot));
  },
  "shared-table": (shot) => {
    return getTableCorners(drawClassroom(shot));
  },
  "large-print-board": ({ input = usual, ...shot }) => {
    return _getBoardTextSize({
      ...shot,
      input,
      text: input.activity.boardText,
    });
  },
};

/** The first quarter frame on which a change of the room is complete. */
function _getCompletion({
  kind,
  ...shot
}: Omit<Shot, "frame"> & Readonly<{ kind: Kind }>): number {
  const read = CHANGED_PAINT[kind];
  const settled = JSON.stringify(read({ ...shot, frame: 150 }));
  assert.notEqual(JSON.stringify(read({ ...shot, frame: 32 })), settled);
  const completion = getQuarterFrames({ from: 33, to: 130 }).find((frame) => {
    return JSON.stringify(read({ ...shot, frame })) === settled;
  });
  assert.ok(completion !== undefined, `${kind} never completes`);
  return completion;
}

test("no label of the later room can be read while it is still crowded", () => {
  CLASSROOM_INPUT_NAMES.forEach((name) => {
    const input: Input = CLASSROOM_INPUTS[name];
    const later = [
      input.phaseLabels.after,
      ...input.adaptations.map(({ label }) => {
        return label;
      }),
    ].filter((label) => {
      // The longest words are the same in every field.
      return label !== input.phaseLabels.before;
    });
    [0, 14, 32, 41].forEach((frame) => {
      const texts = listTexts({ frame, input });
      later.forEach((label) => {
        assert.ok(!texts.includes(label), `${name} f${frame}: ${label}`);
      });
      assert.ok(texts.includes(input.phaseLabels.before), `${name} f${frame}`);
    });
  });
});

test("each adaptation is named on the frame its own change is complete", () => {
  [usual, CLASSROOM_INPUTS.tableOnly, CLASSROOM_INPUTS.printOnly].forEach(
    (input) => {
      input.adaptations.forEach(({ kind, label }) => {
        const completion = _getCompletion({ kind, input });
        const read = (frame: number): number => {
          return _getTextOpacity({ frame, input, text: label });
        };
        assert.ok(completion > 41 && completion < 70, `${kind} ${completion}`);
        assert.equal(read(completion - 0.25), 0, `${kind} f${completion}`);
        assert.ok(read(completion + 1) > 0, `${kind} f${completion + 1}`);
        assert.ok(read(70) >= READABLE, `${kind} at f70: ${read(70)}`);
      });
    },
  );
});

test("the changes follow each other: the desks, the table, the board", () => {
  const completions = usual.adaptations.map(({ kind }) => {
    return _getCompletion({ kind });
  });
  assert.deepEqual(
    completions,
    [...completions].sort((one, other) => {
      return one - other;
    }),
  );
  assert.equal(new Set(completions).size, 3);
  // Nothing moves before f33.
  const rest = drawClassroom({ frame: 14 });
  assert.equal(drawClassroom({ frame: 33 }), rest);
  assert.notDeepEqual(listDesks(drawClassroom({ frame: 36 })), listDesks(rest));
});

test("the words change on f70, when the furniture is at rest", () => {
  CLASSROOM_INPUT_NAMES.forEach((name) => {
    const input: Input = CLASSROOM_INPUTS[name];
    const { before, after } = input.phaseLabels;
    if (before !== after) {
      const read = (frame: number): number[] => {
        return [before, after].map((text) => {
          return _getTextOpacity({ frame, input, text });
        });
      };
      assert.deepEqual(read(69.75), [1, 0], name);
      assert.deepEqual(read(70), [0, 1], name);
    }
    const [settled, held] = [70, 150].map((frame) => {
      const markup = drawClassroom({ frame, input });
      return [listDesks(markup), getTableCorners(markup)];
    });
    assert.deepEqual(settled, held, name);
  });
});

test("the floor stays closed until f70 and has its entrance by f81", () => {
  CLASSROOM_INPUT_NAMES.forEach((name) => {
    const input: Input = CLASSROOM_INPUTS[name];
    const read = (frame: number) => {
      return getOpening(drawClassroom({ frame, input }));
    };
    [14, 41, 69.75].forEach((frame) => {
      assert.equal(read(frame), undefined, `${name} f${frame}`);
    });
    assert.ok(read(72), `${name}: still closed on f72`);
    const [open, held] = [read(81), read(150)];
    assert.ok(open && open.right - open.left >= 45, `${name} f81`);
    assert.deepEqual(open, held, name);
  });
});

test("the approach is drawn from f70 on and complete by f81", () => {
  [usual, wheeledFirstHorseshoe, CLASSROOM_INPUTS.twoWalkers].forEach(
    (input) => {
      const read = (frame: number) => {
        return getMarkedInk({
          ink: getPaintedInkFromMarkup(drawClassroom({ frame, input })),
          name: "data-approach-trace",
        });
      };
      assert.deepEqual(read(69.75), []);
      assert.ok(read(72).length > 0, "nothing of it on f72");
      const complete = read(81);
      complete.forEach(({ opacity }) => {
        assert.ok(opacity >= READABLE, `${opacity} on f81`);
      });
      assert.deepEqual(complete, read(150));
    },
  );
});

/** The learners in the order in which they get somewhere. */
function _getOrder({
  drawn,
  isThere,
}: Readonly<{
  /** The learners of every frame, in the order of the roster. */
  drawn: ReadonlyArray<ReturnType<typeof listLearners>>;
  isThere: (options: Readonly<{ at: Point; start: Point }>) => boolean;
}>): string[] {
  return drawn[0]
    .map(({ id, at: start }, index) => {
      const step = drawn.findIndex((learners) => {
        return isThere({ at: learners[index].at, start });
      });
      assert.ok(step > 0, `${id} never gets there`);
      return { id, step };
    })
    .sort((one, other) => {
      return one.step - other.step;
    })
    .map(prop("id"));
}

test("the learners wait until f82 and then go in one after another", () => {
  CLASSROOM_INPUT_NAMES.forEach((name) => {
    const input: Input = CLASSROOM_INPUTS[name];
    assert.deepEqual(
      listStandings(drawClassroom({ frame: 82, input })),
      listStandings(drawClassroom({ frame: 14, input })),
      `${name} moves before f82`,
    );
    const drawn = getQuarterFrames({ from: 82, to: 120 }).map((frame) => {
      return listLearners(drawClassroom({ frame, input }));
    });
    const focusId = getFocusId(input);
    const [firstToLeave] = _getOrder({
      drawn,
      isThere: ({ at, start }) => {
        return Math.hypot(at.x - start.x, at.y - start.y) > 0.1;
      },
    });
    assert.equal(firstToLeave, focusId, name);
    const entered = _getOrder({
      drawn,
      isThere: ({ at }) => {
        return at.y >= ENTRANCE_Y;
      },
    });
    const others = input.learners.map(prop("id")).filter((id) => {
      return id !== focusId;
    });
    assert.deepEqual(entered, [focusId, ...others], name);
    // Never two of them on the threshold.
    drawn.forEach((learners) => {
      const onThreshold = learners.filter(({ at }) => {
        return Math.abs(at.y - ENTRANCE_Y) < 20;
      });
      assert.ok(onThreshold.length < 2, name);
    });
  });
});

test("everyone has arrived by f120 and nothing changes until the loop fades", () => {
  CLASSROOM_INPUT_NAMES.forEach((name) => {
    const input: Input = CLASSROOM_INPUTS[name];
    const held = drawClassroom({ frame: 120, input });
    [121, 133.5, 150, 165, 168].forEach((frame) => {
      assert.equal(drawClassroom({ frame, input }), held, `${name} f${frame}`);
    });
    assert.notEqual(drawClassroom({ frame: 112, input }), held, name);
  });
});

test("the roster and the words on the board stay the same", () => {
  CLASSROOM_INPUT_NAMES.forEach((name) => {
    const input: Input = CLASSROOM_INPUTS[name];
    const kept = [
      input.activity.label,
      input.activity.boardText,
      input.caption,
      ...input.learners.map(({ label }) => {
        return label;
      }),
    ];
    [14, 41, 62.5, 70, 96, 120, 150].forEach((frame) => {
      const texts = listTexts({ frame, input });
      kept.forEach((label) => {
        assert.ok(texts.includes(label), `${name} f${frame}: ${label}`);
      });
    });
  });
});

/** The furniture as it stands, for comparing two frames. */
function _readFurniture(markup: string): string {
  return JSON.stringify([listDesks(markup), getTableCorners(markup)]);
}

/** The first frame of every step of the scene, up to the loop fade. */
function _getCues({
  last,
  ...shot
}: Omit<Shot, "frame"> & Readonly<{ last: number; input: Input }>) {
  const { after } = shot.input.phaseLabels;
  const drawn = Array.from({ length: last - 32 }, (_, index) => {
    return drawClassroom({ ...shot, frame: 32 + index });
  });
  const find = (isReached: (markup: string) => boolean): number => {
    const step = drawn.findIndex(isReached);
    assert.ok(step >= 0, "a step is missing");
    return 32 + step;
  };
  const atRest = _readFurniture(drawClassroom({ ...shot, frame: last }));
  const waiting = JSON.stringify(listStandings(drawn[0]));
  return {
    rest: find((markup) => {
      return _readFurniture(markup) === atRest;
    }),
    renamed: find((markup) => {
      return markup.includes(after);
    }),
    opening: find((markup) => {
      return getOpening(markup) !== undefined;
    }),
    departure: find((markup) => {
      return JSON.stringify(listStandings(markup)) !== waiting;
    }),
  };
}

test("a theme may change the pace of the room but not its order", () => {
  const { timingThemes, getMotion } = classroomStage;
  timingThemes.forEach((themeName) => {
    [usual, CLASSROOM_INPUTS.wheeledLastOfSix].forEach((input) => {
      const last = LOOP_FRAMES - getMotion(themeName).loopFade.graphic;
      const shot = { input, themeName };
      assert.equal(
        drawClassroom({ ...shot, frame: last - READING_FRAMES }),
        drawClassroom({ ...shot, frame: last }),
        `${themeName} leaves no time to read`,
      );
      const cues = _getCues({ ...shot, last });
      const { rest, renamed, opening, departure } = cues;
      const where = `${themeName}: ${JSON.stringify(cues)}`;
      assert.ok(rest <= renamed && renamed <= opening, where);
      assert.ok(opening < departure && departure < last - 30, where);
    });
  });
});

test("the slowest tempo has everyone in place by f150", () => {
  CLASSROOM_INPUT_NAMES.forEach((name) => {
    const input: Input = CLASSROOM_INPUTS[name];
    const shot = { input, themeName: "slow-tempo" };
    assert.equal(
      drawClassroom({ ...shot, frame: 150 }),
      drawClassroom({ ...shot, frame: 168 }),
      name,
    );
  });
});
