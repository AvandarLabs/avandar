import assert from "node:assert/strict";
import test from "node:test";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { ServiceInkGeometry } from "./servicePaint/ServiceInkGeometry";
import {
  BUILT_IN_THEMES,
  getInk,
  getMarked,
  JOURNEYS,
  NAMED_INPUTS,
  serviceStage,
  SHAPE_THEMES,
  TIMING_THEMES,
} from "./servicePaint/serviceStage";
import type { Input } from "../ChosenServiceAccess.schema";
import type { ServiceInk } from "./servicePaint/getServiceInkFromMarkup";
import { propNotEq } from "@avandar/utils";

type Drawing = { input: Input; frame: number; themeName?: string };

const CHOICE = 30;

/** An entrance's shapes seen from its own middle, with how they are painted. */
function _getEntrance({
  id,
  ...drawing
}: Readonly<Drawing & { id: string }>): string[] {
  const ink = getMarked({
    ink: getInk(drawing),
    mark: "data-entrance",
    value: id,
  }).filter(({ marks }) => {
    // Each service has its own symbol, and each door its own room for a way up.
    return !("data-symbol" in marks || "data-access-route" in marks);
  });
  const { left } = ServiceInkGeometry.getBounds(
    getMarked({ ink, mark: "data-entrance-room" }),
  );
  return ink.map(
    ({ lines, stroke, fill, strokeOpacity, fillOpacity, reach }) => {
      return JSON.stringify({
        stroke,
        fill,
        strokeOpacity,
        fillOpacity,
        reach,
        lines: lines.map((line) => {
          return line.map(({ x, y }) => {
            return [Math.round(x - left), Math.round(y)];
          });
        }),
      });
    },
  );
}

/** The strongest line of a kind of part, as painted on the stage. */
function _getStrongestContrast({
  parts,
  ground,
}: Readonly<{ parts: readonly ServiceInk[]; ground: string }>): number {
  return Math.max(
    ...parts.flatMap(({ stroke, strokeOpacity, fill, fillOpacity, reach }) => {
      const color = stroke ?? fill;
      return color && (reach > 0 || !stroke)
        ? [
            ServiceInkGeometry.getContrast({
              color,
              opacity: stroke ? strokeOpacity : fillOpacity,
              behind: ground,
            }),
          ]
        : [];
    }),
  );
}

Object.entries(NAMED_INPUTS).forEach(([name, input]) => {
  test(`${name}: nothing at an entrance tells the choice before f30`, () => {
    [0, 12, 23, 24, 28, 29.75].forEach((frame) => {
      const [first, ...others] = input.services.map(({ id }) => {
        return _getEntrance({ input, frame, id });
      });
      others.forEach((other) => {
        assert.deepEqual(other, first, `the entrances differ at f${frame}`);
      });
      assert.doesNotMatch(
        serviceStage.draw({ input, frame }),
        /data-choice-label/,
      );
    });
  });
});

[true, false].forEach((showChoiceLabel) => {
  Object.entries(NAMED_INPUTS).forEach(([name, base]) => {
    const input = { ...base, showChoiceLabel };
    test(`${name}, label ${showChoiceLabel ? "on" : "off"}: f30 outlines the chosen door and no other`, () => {
      const accent = "#51a7ff";
      const getOutlined = (frame: number): string[] => {
        const ink = getInk({ input, frame });
        return input.services.flatMap(({ id }) => {
          const frameInk = getMarked({
            ink,
            mark: "data-door-frame",
            value: id,
          });
          assert.ok(frameInk.length > 0, "every door has a frame");
          return frameInk.every(({ stroke, strokeOpacity }) => {
            return stroke === accent && strokeOpacity === 1;
          })
            ? [id]
            : [];
        });
      };
      assert.deepEqual(getOutlined(CHOICE - 0.25), []);
      [CHOICE, 41, 43, 60, 90, 116, 167].forEach((frame) => {
        assert.deepEqual(getOutlined(frame), [input.chosenServiceId]);
        const labels =
          serviceStage.draw({ input, frame }).match(/data-choice-label/g) ?? [];
        assert.equal(labels.length, showChoiceLabel ? 1 : 0);
      });
    });
  });
});

SHAPE_THEMES.forEach((themeName) => {
  test(`${themeName}: the chosen entrance stands out most and the others stay in sight`, () => {
    const { color } = serviceStage.getTheme(themeName).semantic;
    ["default", "changed", "dense"].forEach((name) => {
      const input = NAMED_INPUTS[name];
      [CHOICE, 60, 116].forEach((frame) => {
        const ink = getInk({ input, frame, themeName });
        ["data-door-frame", "data-barrier", "data-door", "data-symbol"].forEach(
          (mark) => {
            const measure = (isChosen: boolean): number[] => {
              return input.services
                .filter(({ id }) => {
                  return (id === input.chosenServiceId) === isChosen;
                })
                .map(({ id }) => {
                  return _getStrongestContrast({
                    parts: getMarked({ ink, mark, value: id }),
                    ground: color.ground,
                  });
                });
            };
            const [chosen] = measure(true);
            measure(false).forEach((other) => {
              assert.ok(
                other < chosen,
                `${mark} f${frame}: other ${other}, chosen ${chosen}`,
              );
              assert.ok(other >= 1.25, `${mark} is lost at ${other}`);
            });
          },
        );
      });
    });
  });
});

/** How far a door, open or closed, stands out from the stage beside it. */
function _getDoorContrast({
  ink,
  id,
  ground,
}: Readonly<{
  ink: readonly ServiceInk[];
  id: string;
  ground: string;
}>): number {
  const { left, top, bottom } = ServiceInkGeometry.getBounds(
    getMarked({ ink, mark: "data-entrance-room", value: id }),
  );
  // Beside the symbol, and over the block and the head of a person inside.
  const point = { x: left + 12, y: (top + bottom) / 2 };
  const face = ink
    .filter((shape) => {
      return ServiceInkGeometry.isCovering({ ink: shape, point });
    })
    .at(-1)!;
  return ServiceInkGeometry.getContrast({
    color: face.fill!,
    opacity: face.fillOpacity,
    behind: ground,
  });
}

SHAPE_THEMES.forEach((themeName) => {
  test(`${themeName}: the open door is no dimmer than a closed one`, () => {
    const { ground } = serviceStage.getTheme(themeName).semantic.color;
    ["default", "changed", "dense"].forEach((name) => {
      const { services, chosenServiceId } = NAMED_INPUTS[name];
      [78, 116].forEach((frame) => {
        const ink = getInk({ input: NAMED_INPUTS[name], frame, themeName });
        const open = _getDoorContrast({ ink, id: chosenServiceId, ground });
        services
          .filter(propNotEq("id", chosenServiceId))
          .forEach(({ id }) => {
            const closed = _getDoorContrast({ ink, id, ground });
            assert.ok(
              BUILT_IN_THEMES.includes(themeName)
                ? open > closed
                : open >= closed,
              `${name}, f${frame}: open ${open}, closed ${closed}`,
            );
          });
      });
    });
  });
});

/** The participant's pointing arm, from the shoulder to the hand. */
function _getPointingArm(
  drawing: Readonly<Drawing>,
): Array<{ x: number; y: number }> {
  const [arm] = getMarked({
    ink: getInk(drawing),
    mark: "data-participant-arm",
  });
  return arm.lines[0];
}

TIMING_THEMES.forEach((themeName) => {
  test(`${themeName}: the participant points from f24, before the door answers`, () => {
    ["default", "changed"].forEach((name) => {
      const input = NAMED_INPUTS[name];
      const getHand = (frame: number): { x: number; y: number } => {
        return _getPointingArm({ input, frame, themeName }).at(-1)!;
      };
      const [before, underway, out, back] = [23.75, 28, 30, 43].map(getHand);
      assert.deepEqual(getHand(12), before);
      const getMove = (hand: { x: number; y: number }): number => {
        return Math.hypot(hand.x - before.x, hand.y - before.y);
      };
      assert.ok(getMove(getHand(25)) > 0, "nothing answers f24");
      assert.ok(getMove(underway) > 10, "no gesture at f28");
      assert.ok(getMove(out) > 25, "the gesture is not out by f30");
      assert.deepEqual(back, before, "the arm is not back by f43");
    });
  });
});

test("the pointing arm aims at the chosen door", () => {
  Object.entries(JOURNEYS).forEach(([name, input]) => {
    const arm = _getPointingArm({ input, frame: 32 });
    const door = ServiceInkGeometry.getBounds(
      getMarked({
        ink: getInk({ input, frame: 32 }),
        mark: "data-entrance-room",
        value: input.chosenServiceId,
      }),
    );
    const [shoulder, hand] = [arm[0], arm.at(-1)!];
    const share = (door.left - shoulder.x) / (hand.x - shoulder.x);
    const aimed = shoulder.y + share * (hand.y - shoulder.y);
    assert.ok(share > 1, name);
    assert.ok(aimed > door.top && aimed < door.bottom, `${name}: ${aimed}`);
  });
});

test("no part of a hidden or later step is drawn on a quarter frame before it", () => {
  const input = NAMED_INPUTS.default;
  getQuarterFrames({ from: 0, to: CHOICE - 0.25 }).forEach((frame) => {
    const markup = serviceStage.draw({ input, frame });
    assert.doesNotMatch(markup, /data-choice-label/);
    assert.equal(/data-choice-point/.test(markup), frame >= 24);
  });
});

BUILT_IN_THEMES.forEach((themeName) => {
  test(`${themeName}: frames look the same whatever was drawn before`, () => {
    const input = NAMED_INPUTS.default;
    const frames = [116, 30, 78, 12, 98.25, 60.5, 43, 104, 24];
    const forward = frames.map((frame) => {
      return serviceStage.draw({ input, frame, themeName });
    });
    const backward = [...frames].reverse().map((frame) => {
      return serviceStage.draw({ input, frame, themeName });
    });
    assert.deepEqual(backward.reverse(), forward);
  });
});
