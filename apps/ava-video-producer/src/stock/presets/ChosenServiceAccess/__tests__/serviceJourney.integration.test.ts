import assert from "node:assert/strict";
import test from "node:test";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { ServiceInkGeometry } from "./servicePaint/ServiceInkGeometry";
import {
  getInk,
  getMarked,
  JOURNEYS,
  NAMED_INPUTS,
  serviceStage,
  TIMING_THEMES,
} from "./servicePaint/serviceStage";
import type { Input } from "../ChosenServiceAccess.schema";
import type { ServiceInk } from "./servicePaint/getServiceInkFromMarkup";

/** The two kinds of entrance, each with the other kind of person. */
const TIMED_INPUTS = ["default", "changed"] as const;
const LAST_FRAME_AT_REST = 78;
const SETTLED = 115;
const LOOP_FRAMES = 180;

type Drawing = { input: Input; frame: number; themeName?: string };

function _getPart({
  mark,
  value,
  ...drawing
}: Readonly<Drawing & { mark: string; value?: string }>): ServiceInk[] {
  return getMarked({ ink: getInk(drawing), mark, value });
}

function _getShape(ink: readonly ServiceInk[]): string {
  return JSON.stringify(
    ink.map(({ lines }) => {
      return lines;
    }),
  );
}

function _getParticipantShape(drawing: Readonly<Drawing>): string {
  return _getShape(_getPart({ ...drawing, mark: "data-participant-position" }));
}

function _getBarrierShape(drawing: Readonly<Drawing>): string {
  return _getShape(
    _getPart({
      ...drawing,
      mark: "data-barrier",
      value: drawing.input.chosenServiceId,
    }),
  );
}

function _getHand(drawing: Readonly<Drawing>): { x: number; y: number } {
  const { left, right, top, bottom } = ServiceInkGeometry.getBounds(
    _getPart({ ...drawing, mark: "data-staff-hand" }),
  );
  return { x: (left + right) / 2, y: (top + bottom) / 2 };
}

/** Where the participant is along the way. */
function _getProgress(drawing: Readonly<Drawing>): number {
  const markup = serviceStage.draw(drawing);
  return Number(
    markup.match(/data-participant-position[^>]*data-x="([^"]*)"/)![1],
  );
}

/** The first frame from which a drawing stays as it is, up to a last one. */
function _getSettledFrame({
  read,
  from,
  to,
}: Readonly<{
  read: (frame: number) => string;
  from: number;
  to: number;
}>): number {
  const last = read(to);
  return (
    getQuarterFrames({ from, to })
      .reverse()
      .find((frame) => {
        return read(frame) !== last;
      }) ?? from
  );
}

Object.entries(NAMED_INPUTS)
  .filter(([, { accessChange }]) => {
    return accessChange === "unfold-ramp";
  })
  .forEach(([name, input]) => {
    test(`${name}: nothing but the ramp ever crosses the gap at a step`, () => {
      [0, 12, 23, 30, 43, 44, 52, 60, 68, 77.75, 78, 116, 150].forEach(
        (frame) => {
          const ink = getInk({ input, frame });
          const people = ["data-participant-position", "data-staff"];
          input.services.forEach(({ id }) => {
            const hinge = _getPart({
              input,
              frame: 12,
              mark: "data-barrier",
              value: id,
            })[0].lines[0][0];
            const crossing = ink.filter((shape) => {
              const { left, right, top, bottom } = ServiceInkGeometry.getBounds(
                [shape],
              );
              return (
                shape.marks["data-barrier"] !== id &&
                shape.marks["data-barrier-handle"] !== id &&
                !people.some((mark) => {
                  return mark in shape.marks;
                }) &&
                left < hinge.x - 6 &&
                right > hinge.x - 48 &&
                top < 420 &&
                bottom > hinge.y + 4
              );
            });
            assert.deepEqual(
              crossing.map(({ source }) => {
                return source;
              }),
              [],
              `something crosses the gap of ${JSON.stringify(id)} at f${frame}`,
            );
          });
        },
      );
    });
  });

Object.entries(NAMED_INPUTS).forEach(([name, input]) => {
  test(`${name}: at f43 every barrier still stands as it did at f12`, () => {
    const [early, late] = [12, 43].map((frame) => {
      return input.services.map(({ id }) => {
        return _getShape(
          _getPart({ input, frame, mark: "data-barrier", value: id }),
        );
      });
    });
    assert.deepEqual(late, early);
  });
});

Object.entries(NAMED_INPUTS).forEach(([name, input]) => {
  test(`${name}: only the chosen entrance changes from f12 to the loop fade`, () => {
    input.services
      .filter(({ id }) => {
        return id !== input.chosenServiceId;
      })
      .forEach(({ id }) => {
        const read = (frame: number): string => {
          return JSON.stringify(
            _getPart({ input, frame, mark: "data-entrance", value: id }),
          );
        };
        const early = read(12);
        assert.notEqual(early, "[]");
        [29.75, 30, 44, 60, 78, 97, 116, 167].forEach((frame) => {
          assert.equal(read(frame), early, `${id} differs at f${frame}`);
        });
      });
  });
});

Object.entries(NAMED_INPUTS).forEach(([name, input]) => {
  test(`${name}: the staff's hand stays on the barrier's handle while it moves`, () => {
    const moving = getQuarterFrames({
      from: 44,
      to: LAST_FRAME_AT_REST,
    }).filter((frame) => {
      return (
        _getBarrierShape({ input, frame }) !==
        _getBarrierShape({ input, frame: frame - 0.25 })
      );
    });
    assert.ok(moving.length > 60, "the barrier takes its time");
    moving.forEach((frame) => {
      const hand = _getHand({ input, frame });
      const barrier = _getPart({
        input,
        frame,
        mark: "data-barrier",
        value: input.chosenServiceId,
      });
      const handle = ServiceInkGeometry.getBounds(
        _getPart({
          input,
          frame,
          mark: "data-barrier-handle",
          value: input.chosenServiceId,
        }),
      );
      const offset = Math.hypot(
        hand.x - (handle.left + handle.right) / 2,
        hand.y - (handle.top + handle.bottom) / 2,
      );
      assert.ok(offset <= 2, `the hand is ${offset} off its handle, f${frame}`);
      // The handle itself is on the barrier.
      const { left, right, top, bottom } =
        ServiceInkGeometry.getBounds(barrier);
      assert.ok(
        hand.x >= left && hand.x <= right && hand.y >= top && hand.y <= bottom,
        `the handle has left the barrier at f${frame}`,
      );
    });
  });
});

/** Every timed input under every timing, with where its loop fade starts. */
const TIMINGS = TIMING_THEMES.flatMap((themeName) => {
  const { semantic } = serviceStage.getTheme(themeName);
  const loopFade = LOOP_FRAMES - semantic.motion.loopFade.graphic;
  return TIMED_INPUTS.map((name) => {
    return { name, input: NAMED_INPUTS[name], themeName, loopFade };
  });
});

TIMINGS.forEach(({ name, input, themeName, loopFade }) => {
  test(`${name}, ${themeName}: the participant waits until the entrance is ready`, () => {
    const waiting = _getParticipantShape({ input, frame: 44, themeName });
    getQuarterFrames({ from: 44, to: LAST_FRAME_AT_REST }).forEach((frame) => {
      assert.equal(
        _getParticipantShape({ input, frame, themeName }),
        waiting,
        `the participant moves at f${frame}`,
      );
    });
    const ready = _getBarrierShape({
      input,
      frame: LAST_FRAME_AT_REST,
      themeName,
    });
    assert.equal(
      _getBarrierShape({ input, frame: loopFade, themeName }),
      ready,
      "the barrier still moves after the participant may go",
    );
    assert.notEqual(_getBarrierShape({ input, frame: 43, themeName }), ready);
  });
});

TIMINGS.forEach(({ name, input, themeName, loopFade }) => {
  test(`${name}, ${themeName}: the participant goes in one forward move`, () => {
    const frames = getQuarterFrames({
      from: LAST_FRAME_AT_REST,
      to: SETTLED,
    });
    const places = frames.map((frame) => {
      return _getProgress({ input, frame, themeName });
    });
    const steps = places.slice(1).map((place, index) => {
      return place - places[index];
    });
    assert.ok(
      steps.every((step) => {
        return step >= -1e-9;
      }),
      "the participant goes back",
    );
    assert.ok(steps[3] > 0 || steps[2] > 0, "nobody moves by f79");
    assert.equal(
      places.at(-1),
      _getProgress({ input, frame: loopFade, themeName }),
      `the participant is not inside by f${SETTLED}`,
    );
  });
});

TIMINGS.forEach(({ name, input, themeName, loopFade }) => {
  test(`${name}, ${themeName}: the picture holds from f116 to the loop fade`, () => {
    const settled = serviceStage.draw({ input, frame: 116, themeName });
    Array.from({ length: loopFade - 116 }, (_, index) => {
      return 117 + index;
    }).forEach((frame) => {
      assert.equal(
        serviceStage.draw({ input, frame, themeName }),
        settled,
        `something still changes at f${frame}`,
      );
    });
  });
});

Object.entries(JOURNEYS).forEach(([name, input]) => {
  test(`${name}: the participant neither stops on the way nor jumps at the end`, () => {
    const frames = Array.from({ length: SETTLED - 78 + 1 }, (_, index) => {
      return 78 + index;
    });
    const places = frames.map((frame) => {
      return _getProgress({ input, frame });
    });
    const steps = places.slice(1).map((place, index) => {
      return place - places[index];
    });
    const fastest = steps.indexOf(Math.max(...steps));
    steps.forEach((step, index) => {
      const nextStep = steps[index + 1];
      if (nextStep !== undefined) {
        assert.ok(
          index < fastest ? nextStep >= step - 1e-6 : nextStep <= step + 1e-6,
          `the participant slows down and speeds up again at f${79 + index}`,
        );
      }
    });
    assert.ok(steps.at(-1)! <= 1.5 * steps.at(-2)!, "the last step is a jump");
  });
});

test("the barrier is back in its first place in no frame once it is ready", () => {
  TIMED_INPUTS.forEach((name) => {
    const input = NAMED_INPUTS[name];
    const read = (frame: number): string => {
      return _getBarrierShape({ input, frame });
    };
    const settled = _getSettledFrame({ read, from: 44, to: 167 });
    assert.ok(settled <= LAST_FRAME_AT_REST, `settled only at f${settled}`);
  });
});
