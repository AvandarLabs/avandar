import assert from "node:assert/strict";
import test from "node:test";
import {
  getArmCounts,
  getPeopleFromMarkup,
} from "../../../primitives/PersonGlyph/__tests__/getPeopleFromMarkup";
import {
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  BOUNDARY_INPUTS,
  boundaryStage,
  DEFERRED_INPUTS,
  drawBoundary,
  getResultWords,
  isWithinSides,
  listTexts,
  MOVED_INPUTS,
  readFrame,
} from "./boundaryStage";
import type { Input } from "../ProtectedWorkBoundary.schema";
import type { Shot } from "./boundaryStage";
import { prop } from "@avandar/utils";

const { timingThemes } = boundaryStage;
const { default: usual, rescheduledHatch } = BOUNDARY_INPUTS;
const ALL_INPUTS = [...DEFERRED_INPUTS, ...MOVED_INPUTS];
/** An opacity from which a word or a mark counts as fully readable. */
const READABLE = 0.9;

/** One deferred and one moved request: a theme only changes their timing. */
const TIMED_INPUTS: Input[] = [usual, BOUNDARY_INPUTS.eightBack];

/** Every input under Classic, and the two that differ in timing elsewhere. */
function _getInputs({
  themeName,
  inputs = ALL_INPUTS,
}: Readonly<{ themeName: string; inputs?: Input[] }>): Input[] {
  return inputs.filter((input) => {
    return themeName === "classic" || TIMED_INPUTS.includes(input);
  });
}

/** Every quarter frame under Classic, and each fourth frame elsewhere. */
function _getFrames(
  options: Readonly<{ from: number; to: number; themeName: string }>,
): number[] {
  const { themeName, ...span } = options;
  return getQuarterFrames(span).filter((_frame, step) => {
    return themeName === "classic" || step % 16 === 0;
  });
}

function _getCenter({ left, right }: { left: number; right: number }): number {
  return (left + right) / 2;
}

/** How strongly the marks of a name are painted, or 0 if they are not. */
function _getOpacity({
  name,
  ...shot
}: Readonly<Shot & { name: string }>): number {
  const markup = drawBoundary(shot);
  const tag = markup.match(new RegExp(`<g[^>]*${name}[^>]*>`))?.[0];
  return tag ? Number(tag.match(/opacity="([^"]+)"/)?.[1] ?? 1) : 0;
}

test("the plan with all its names comes at f12 and stands by f37", () => {
  timingThemes.forEach((themeName) => {
    const read = (frame: number): string[] => {
      return listTexts({ frame, input: rescheduledHatch, themeName })
        .filter(({ opacity }) => {
          return frame < 12 || opacity >= READABLE;
        })
        .map(prop("label"));
    };
    const { workerLabel, labels, slots } = rescheduledHatch;
    const before = [workerLabel, labels.unit, labels.example];
    assert.deepEqual(read(11.75).sort(), [...before].sort(), themeName);
    const plan = slots.flatMap(({ label, kind, workLabel }) => {
      return [label, labels[kind], ...(workLabel ? [workLabel] : [])];
    });
    const all = [...before, labels.protected, ...plan];
    assert.deepEqual(read(37).sort(), all.sort(), themeName);
  });
});

test("nothing of an answer is painted before its cue", () => {
  const cues = { "data-request-body": 38, "data-waiting-place": 74 };
  timingThemes.forEach((themeName) => {
    Object.entries(cues).forEach(([name, cue]) => {
      const read = (frame: number) => {
        return readFrame({ frame, themeName }).get(name);
      };
      assert.equal(read(cue - 0.25), undefined, `${themeName} ${name}`);
      assert.ok(read(cue), `${themeName} ${name}`);
    });
    _getInputs({ themeName }).forEach((input) => {
      const words = getResultWords(input);
      const count = (frame: number): number => {
        return listTexts({ frame, input, themeName }).filter((text) => {
          return text.label === words && text.opacity >= READABLE;
        }).length;
      };
      const marks = ["data-disposition-caption", "data-disposition-link"];
      marks.forEach((name) => {
        const { get } = readFrame({ frame: 118.75, input, themeName });
        assert.equal(get(name), undefined, `${themeName} ${name}`);
      });
      assert.equal(count(119) - count(118.75), 1, themeName);
    });
  });
});

test("the card stands over the asked block, outside the plan", () => {
  timingThemes.forEach((themeName) => {
    _getInputs({ themeName }).forEach((input) => {
      const { requestedSlotId } = input.request;
      _getFrames({ from: 62, to: 73.75, themeName }).forEach((frame) => {
        const { get } = readFrame({ frame, input, themeName });
        const card = get("data-request-body")!;
        const slot = get("data-slot-body", requestedSlotId)!;
        const distance = Math.abs(_getCenter(card) - _getCenter(slot));
        assert.ok(distance < 0.6, `${themeName} f${frame} ${distance}`);
        assert.ok(isWithinSides(card, slot), `${themeName} f${frame}`);
      });
    });
  });
});

test("nothing that moves or explains touches a protected block", () => {
  const moving = [
    "data-request-body",
    "data-worker-hand",
    "data-worker-arm",
    "data-waiting-place",
    "data-disposition-link",
  ];
  timingThemes.forEach((themeName) => {
    _getInputs({ themeName }).forEach((input) => {
      const { slots, request } = input;
      const closed = slots.filter(({ id }) => {
        return id !== request.agreedSlotId;
      });
      _getFrames({ from: 38, to: 126, themeName }).forEach((frame) => {
        const { get } = readFrame({ frame, input, themeName });
        moving.forEach((name) => {
          const part = get(name);
          closed.forEach(({ id }) => {
            const slot = get("data-slot-body", id)!;
            const isClear = !part || !isOverlapping(part, slot);
            assert.ok(isClear, `${themeName} ${name} on ${id} f${frame}`);
          });
        });
      });
    });
  });
});

test("a deferred card goes back beside the worker and stays there", () => {
  timingThemes.forEach((themeName) => {
    _getInputs({ themeName, inputs: DEFERRED_INPUTS }).forEach((input) => {
      const frames = _getFrames({ from: 74, to: 150, themeName });
      const places = frames.map((frame) => {
        const { get } = readFrame({ frame, input, themeName });
        const card = get("data-request-body")!;
        const place = get("data-waiting-place")!;
        const plan = get("data-slot-body")!;
        const lowest = Math.max(card.bottom, place.bottom);
        assert.ok(plan.top - lowest >= 20, `${themeName} f${frame}`);
        return { card, place, frame };
      });
      const { card: rest, place } = places.at(-1)!;
      assert.ok(place.right - place.left <= 245, themeName);
      assert.ok(rest.left - place.left >= 6, themeName);
      assert.ok(place.right - rest.right >= 6, themeName);
      assert.ok(isInside(rest, place), themeName);
      places.forEach(({ card, frame }, step) => {
        if (frame >= 118) {
          assert.deepEqual(card, rest, `${themeName} f${frame}`);
        }
        const before = places[step - 1]?.card ?? card;
        assert.ok(card.left <= before.left + 1e-6, `${themeName} f${frame}`);
      });
    });
  });
});

test("a moved card comes down only over its own block", () => {
  timingThemes.forEach((themeName) => {
    _getInputs({ themeName, inputs: MOVED_INPUTS }).forEach((input) => {
      const { requestedSlotId, agreedSlotId } = input.request;
      const read = (frame: number) => {
        const { get } = readFrame({ frame, input, themeName });
        return {
          card: get("data-request-body")!,
          slot: get("data-slot-body", agreedSlotId!)!,
        };
      };
      const lane = read(73).card.top;
      _getFrames({ from: 74, to: 119, themeName }).forEach((frame) => {
        const { card, slot } = read(frame);
        const isOver = isWithinSides(card, slot);
        const isUp = Math.abs(card.top - lane) < 1e-6;
        assert.ok(isOver || isUp, `${themeName} ${requestedSlotId} f${frame}`);
      });
      const { card: landed, slot } = read(118);
      assert.ok(isInside(landed, slot), themeName);
      [119, 135, 150].forEach((frame) => {
        assert.deepEqual(read(frame).card, landed, `${themeName} f${frame}`);
      });
      const width = slot.right - slot.left;
      assert.ok(width - (landed.right - landed.left) < 6, themeName);
    });
  });
});

test("the card and the hand never leap", () => {
  timingThemes.forEach((themeName) => {
    _getInputs({ themeName, inputs: TIMED_INPUTS }).forEach((input) => {
      const frames = Array.from({ length: 89 }, (_, step) => {
        return 38 + step;
      });
      const places = frames.map((frame) => {
        const { get } = readFrame({ frame, input, themeName });
        return [get("data-request-body")!, get("data-worker-hand")!];
      });
      places.slice(1).forEach((parts, step) => {
        parts.forEach(({ left, top }, index) => {
          const last = places[step][index];
          const way = Math.hypot(left - last.left, top - last.top);
          assert.ok(way < 200, `${themeName} f${39 + step} ${way}`);
        });
      });
    });
  });
});

test("the card goes as fast as the theme wants, up to its cues", () => {
  const read = (themeName: string): number => {
    const { get } = readFrame({ frame: 48, themeName });
    return get("data-request-body")!.left;
  };
  assert.ok(read("fast-tempo") > read("classic") + 10);
});

test("only the asked block answers, and only once", () => {
  timingThemes.forEach((themeName) => {
    _getInputs({ themeName }).forEach((input) => {
      const { requestedSlotId } = input.request;
      const name = "data-boundary-answer";
      const read = (frame: number) => {
        return _getOpacity({ frame, input, themeName, name });
      };
      assert.equal(read(37), 0, themeName);
      [68, 71, 73].forEach((frame) => {
        assert.ok(read(frame) >= READABLE, `${themeName} f${frame}`);
      });
      [90, 119, 150].forEach((frame) => {
        assert.equal(read(frame), 0, `${themeName} f${frame}`);
      });
      const { get } = readFrame({ frame: 70, input, themeName });
      const slot = get("data-slot-body", requestedSlotId)!;
      assert.ok(isInside(get(name)!, slot), themeName);
    });
  });
  const strengths = getQuarterFrames({ from: 38, to: 100 }).map((frame) => {
    return _getOpacity({ frame, name: "data-boundary-answer" });
  });
  const top = strengths.indexOf(Math.max(...strengths));
  strengths.slice(1).forEach((strength, step) => {
    const isRising = step < top;
    const change = strength - strengths[step];
    assert.ok(change > -0.5, "it fades and is not cut off");
    assert.ok(isRising ? change >= -1e-6 : change <= 1e-6, `${step}`);
  });
});

test("the hand holds the card on its rail and is back when it rests", () => {
  timingThemes.forEach((themeName) => {
    _getInputs({ themeName }).forEach((input) => {
      const read = (frame: number) => {
        return readFrame({ frame, input, themeName }).get("data-worker-hand")!;
      };
      _getFrames({ from: 39, to: 96, themeName }).forEach((frame) => {
        const { get } = readFrame({ frame, input, themeName });
        const card = get("data-request-body")!;
        const distance = Math.abs(
          _getCenter(get("data-worker-hand")!) - card.left,
        );
        assert.ok(distance < 3, `${themeName} f${frame} ${distance}`);
      });
      assert.deepEqual(read(130), read(30), themeName);
    });
  });
});

test("the worker shows two arms on every frame", () => {
  // Only the hand moves an arm, and it does so on these frames.
  const moving = Array.from({ length: 180 }, (_, step) => {
    return 37 + step / 2;
  });
  const frames = [0, 12, 24, ...moving, 140, 167];
  const listCounts = (input: Input) => {
    return frames.flatMap((frame) => {
      return getPeopleFromMarkup(drawBoundary({ frame, input })).map(
        (person) => {
          const added = person.addedArms.length;
          return { frame, added, ...getArmCounts(person) };
        },
      );
    });
  };
  ALL_INPUTS.forEach((input) => {
    const counts = listCounts(input);
    assert.equal(counts.length, frames.length);
    assert.deepEqual(
      counts.filter(({ clear, apart, added }) => {
        return clear !== 2 || apart !== 2 || added !== 1;
      }),
      [],
    );
  });
});

test("the last picture stands by f126 at every tempo", () => {
  timingThemes.forEach((themeName) => {
    _getInputs({ themeName }).forEach((input) => {
      const last = drawBoundary({ frame: 150, input, themeName });
      [126, 140, 165].forEach((frame) => {
        const markup = drawBoundary({ frame, input, themeName });
        assert.equal(markup, last, `${themeName} f${frame}`);
      });
    });
  });
});
