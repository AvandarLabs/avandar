import assert from "node:assert/strict";
import test from "node:test";
import { getUnion } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  EXCHANGE_INPUTS,
  EXCHANGE_NAMES,
  exchangeStage,
  getExperts,
  getLabels,
} from "./exchangeStage";
import type { Shot } from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import type { Input } from "../ExpertiseRoleExchange.schema";

type Point = { x: number; y: number };

const { drawShot, getMarkedInk, getMarkedPoint, timingThemes } = exchangeStage;
const HAND = { name: "data-hand-of", x: "cx", y: "cy" };

function _getHand({
  personId,
  ...shot
}: Readonly<Shot<Input> & Readonly<{ personId: string }>>): Point {
  return getMarkedPoint({ ...shot, ...HAND, value: personId })!;
}

function _getGrip(shot: Readonly<Shot<Input>>): Point {
  return getMarkedPoint({ ...shot, name: "data-grip", x: "cx", y: "cy" })!;
}

/** The spot of the tool that is held, or undefined without a tool. */
function _getHold(shot: Readonly<Shot<Input>>): Point | undefined {
  return getMarkedPoint({
    ...shot,
    name: "data-demonstration-tool",
    x: "data-hold-x",
    y: "data-hold-y",
  });
}

function _getDistance([one, other]: readonly [
  Readonly<Point>,
  Readonly<Point> | undefined,
]): number {
  return other
    ? Math.hypot(one.x - other.x, one.y - other.y)
    : Number.POSITIVE_INFINITY;
}

/** Every input under Classic, and two of them under every other theme. */
const TIMED_INPUTS = timingThemes.flatMap((themeName) => {
  const names =
    themeName === "classic"
      ? EXCHANGE_NAMES
      : (["default", "changed"] as const);
  return names.map((name) => {
    return {
      name,
      input: EXCHANGE_INPUTS[name],
      themeName,
      where: `${name} ${themeName}`,
    };
  });
});

/** The opacities of what says who shows which topic at the table. */
function _getActivity({
  topicIndex,
  ...shot
}: Readonly<
  Shot<Input> & Readonly<{ input: Input; topicIndex: number }>
>): number[] {
  const { topics, labels } = shot.input;
  return [topics[topicIndex].label, labels.demonstrates, labels.learns].map(
    (text) => {
      return getLabels({ ...shot, text })[0]?.opacity ?? 0;
    },
  );
}

test("both people are whole and named at f34 in any theme", () => {
  timingThemes.forEach((themeName) => {
    const shot = { frame: 34, themeName };
    EXCHANGE_INPUTS.default.people.forEach(({ id, label, roleLabel }) => {
      [label, roleLabel].forEach((text) => {
        assert.ok(
          getLabels({ ...shot, text })[0].opacity >= 0.9,
          `${themeName} ${text}`,
        );
      });
      const ink = getMarkedInk({ ...shot, name: "data-hand-of", value: id });
      assert.ok(ink[0].opacity >= 0.9, themeName);
    });
  });
});

test("name, job and role stand centered on each person, on every seat", () => {
  (["default", "changed", "jobsOff"] as const).forEach((name) => {
    const input = EXCHANGE_INPUTS[name];
    [34, 60, 120, 150].forEach((frame) => {
      const seats = [
        ...drawShot({ frame, input }).matchAll(
          /translate\((\S+) \S+\) scale\(1\.5\)/g,
        ),
      ].map(([, x]) => {
        return Number(x);
      });
      const shown = frame < 107 ? 0 : 1;
      input.people.forEach(({ id, label, roleLabel }, index) => {
        const role =
          input.topics[shown].expertId === id ? "demonstrates" : "learns";
        const texts = [
          label,
          ...(input.showJobRoles ? [roleLabel] : []),
          ...(frame > 34 ? [input.labels[role]] : []),
        ];
        texts.forEach((text) => {
          const [first] = getLabels({ frame, input, text });
          const middle = (first.left + first.right) / 2;
          assert.ok(
            Math.abs(middle - seats[index]) <= 1.5,
            `${name} f${frame} ${text} ${middle}`,
          );
        });
      });
    });
  });
});

test("names and roles stay where they are without the jobs", () => {
  const { jobsOff } = EXCHANGE_INPUTS;
  const jobsOn = { ...jobsOff, showJobRoles: true };
  [34, 60, 120, 150].forEach((frame) => {
    const { demonstrates, learns } = jobsOff.labels;
    ["Mara", "Eli", ...(frame > 34 ? [demonstrates, learns] : [])].forEach(
      (text) => {
        assert.deepEqual(
          getLabels({ frame, input: jobsOff, text }),
          getLabels({ frame, input: jobsOn, text }),
          `f${frame} ${text}`,
        );
      },
    );
  });
});

test("the first topic, both roles and the tool come at f35, not before", () => {
  TIMED_INPUTS.forEach(({ name, input, themeName, where }) => {
    const shot = { input, themeName };
    const early = { ...shot, frame: 34.75 };
    if (name !== "dense" && name !== "denseOpposite") {
      assert.deepEqual(
        _getActivity({ ...early, topicIndex: 0 }),
        [0, 0, 0],
        where,
      );
    }
    assert.equal(_getHold(early), undefined, where);
    [45, 60, 72, 93].forEach((frame) => {
      _getActivity({ ...shot, frame, topicIndex: 0 }).forEach((opacity) => {
        assert.ok(opacity >= 0.9, `${where} f${frame} ${opacity}`);
      });
    });
  });
});

/** The demonstrations of an input: when the hand is on the tool, and whose. */
function _getDemonstrations(input: Input) {
  const [first, second] = getExperts(input);
  return [
    { personId: first.id, from: 45, to: 72, kind: input.topics[0] },
    { personId: second.id, from: 117, to: 150, kind: input.topics[1] },
  ];
}

test("the hand of whoever demonstrates holds the tool all the way", () => {
  TIMED_INPUTS.forEach(({ input, themeName, where }) => {
    _getDemonstrations(input).forEach(({ personId, from, to, kind }) => {
      getQuarterFrames({ from, to }).forEach((frame) => {
        const shot = { frame, input, themeName };
        assert.ok(
          _getDistance([_getHand({ ...shot, personId }), _getHold(shot)]) <=
            0.5,
          `${where} f${frame}`,
        );
        assert.ok(
          drawShot(shot).includes(
            `data-demonstration-tool="${kind.demonstration}"`,
          ),
          `${where} f${frame}`,
        );
      });
    });
  });
});

test("both demonstrations take the same frames and the same room", () => {
  (["default", "changed", "toolsSwapped"] as const).forEach((name) => {
    const input = EXCHANGE_INPUTS[name];
    const [first, second] = [35, 107].map((cue) => {
      const boxes = getQuarterFrames({ from: cue + 10, to: cue + 30 }).map(
        (frame) => {
          return getUnion(
            getMarkedInk({ frame, input, name: "data-demonstration-tool" }),
          )!;
        },
      );
      const box = getUnion(boxes)!;
      const holds = getQuarterFrames({ from: cue, to: cue + 36 }).map(
        (frame) => {
          return _getHold({ frame, input })!;
        },
      );
      const moving = holds.slice(1).flatMap((hold, index) => {
        return _getDistance([hold, holds[index]]) > 1e-6 ? [index / 4] : [];
      });
      return {
        width: box.right - box.left,
        height: box.bottom - box.top,
        starts: moving[0],
        ends: moving.at(-1)!,
      };
    });
    assert.deepEqual(
      [second.starts, second.ends],
      [first.starts, first.ends],
      name,
    );
    assert.ok(first.ends <= 30, `${name} done by ${first.ends}`);
    assert.ok(Math.abs(first.width - second.width) <= 10, name);
    assert.ok(Math.abs(first.height - second.height) <= 6, name);
  });
});

test("the board carries no tool while it moves", () => {
  timingThemes.forEach((themeName) => {
    (["default", "changed"] as const).forEach((name) => {
      const input = EXCHANGE_INPUTS[name];
      getQuarterFrames({ from: 83, to: 106.75 }).forEach((frame) => {
        assert.equal(
          _getHold({ frame, input, themeName }),
          undefined,
          `${name} ${themeName} f${frame}`,
        );
      });
    });
  });
});

test("the board goes one way from the first to the second expert, f83 to f103", () => {
  timingThemes.forEach((themeName) => {
    (["default", "changed"] as const).forEach((name) => {
      const input = EXCHANGE_INPUTS[name];
      const shot = { input, themeName };
      const direction = name === "default" ? 1 : -1;
      const start = _getGrip({ ...shot, frame: 30 });
      const end = _getGrip({ ...shot, frame: 103 });
      const where = `${name} ${themeName}`;
      assert.ok((end.x - start.x) * direction > 100, where);
      [45, 72, 83].forEach((frame) => {
        assert.deepEqual(_getGrip({ ...shot, frame }), start, where);
      });
      [106, 120, 150].forEach((frame) => {
        assert.deepEqual(_getGrip({ ...shot, frame }), end, where);
      });
      const grips = getQuarterFrames({ from: 83, to: 103 }).map((frame) => {
        return _getGrip({ ...shot, frame });
      });
      grips.slice(1).forEach(({ x, y }, index) => {
        assert.ok((x - grips[index].x) * direction >= -1e-6, where);
        assert.equal(y, start.y, where);
      });
    });
  });
});

test("both hands are on the one grip at f93 and only the second at f103", () => {
  TIMED_INPUTS.forEach(({ input, themeName, where }) => {
    const [giver, receiver] = getExperts(input);
    const getMiss = ([frame, personId]: readonly [number, string]) => {
      const shot = { frame, input, themeName };
      return _getDistance([_getHand({ ...shot, personId }), _getGrip(shot)]);
    };
    getQuarterFrames({ from: 83, to: 93 }).forEach((frame) => {
      assert.ok(getMiss([frame, giver.id]) <= 0.5, `${where} f${frame}`);
    });
    getQuarterFrames({ from: 93, to: 106.75 }).forEach((frame) => {
      assert.ok(getMiss([frame, receiver.id]) <= 0.5, `${where} f${frame}`);
    });
    assert.ok(getMiss([83, receiver.id]) > 20, where);
    assert.ok(getMiss([103, giver.id]) > 20, where);
    assert.ok(getMiss([106, giver.id]) > getMiss([97, giver.id]), where);
  });
});

test("the second topic, its roles and its tool appear whole at f107", () => {
  timingThemes.forEach((themeName) => {
    (["default", "changed", "toolsSwapped"] as const).forEach((name) => {
      const input = EXCHANGE_INPUTS[name];
      const shot = { input, themeName };
      const where = `${name} ${themeName}`;
      getQuarterFrames({ from: 35, to: 106.75 }).forEach((frame) => {
        assert.deepEqual(
          getLabels({ ...shot, frame, text: input.topics[1].label }),
          [],
          `${where} f${frame}`,
        );
      });
      [104, 106, 106.75].forEach((frame) => {
        assert.deepEqual(
          _getActivity({ ...shot, frame, topicIndex: 0 }),
          [0, 0, 0],
          `${where} f${frame}`,
        );
      });
      [107, 120, 137, 150].forEach((frame) => {
        _getActivity({ ...shot, frame, topicIndex: 1 }).forEach((opacity) => {
          assert.ok(opacity >= 0.9, `${where} f${frame}`);
        });
        getMarkedInk({
          ...shot,
          frame,
          name: "data-demonstration-tool",
        }).forEach(({ opacity }) => {
          assert.ok(opacity >= 0.9, `${where} f${frame}`);
        });
        assert.ok(_getHold({ ...shot, frame }), where);
      });
    });
  });
});

test("the roles change places when the topic changes", () => {
  (["default", "changed"] as const).forEach((name) => {
    const input = EXCHANGE_INPUTS[name];
    const [first, second] = [60, 120].map((frame) => {
      const [shows] = getLabels({
        frame,
        input,
        text: input.labels.demonstrates,
      });
      const [learns] = getLabels({ frame, input, text: input.labels.learns });
      return Math.sign(learns.left - shows.left);
    });
    assert.equal(first, name === "default" ? 1 : -1);
    assert.equal(second, -first);
  });
});

test("two rows say who showed which topic, from f138 on", () => {
  timingThemes.forEach((themeName) => {
    (["default", "changed"] as const).forEach((name) => {
      const input = EXCHANGE_INPUTS[name];
      const shot = { input, themeName };
      const where = `${name} ${themeName}`;
      const experts = getExperts(input);
      const early = { ...shot, frame: 137.75 };
      [...experts, { label: input.closingLabel }].forEach(
        ({ label }, index) => {
          const expected = index < 2 ? 1 : 0;
          assert.equal(getLabels({ ...early, text: label }).length, expected);
        },
      );
      const late = { ...shot, frame: 150 };
      const rows = input.topics.map(({ label }, index) => {
        const row = [
          getLabels({ ...late, text: label }).at(-1)!,
          getLabels({ ...late, text: experts[index].label }).at(-1)!,
          getLabels({ ...late, text: input.labels.demonstrates })[index + 1],
        ];
        row.forEach(({ opacity, top }) => {
          assert.ok(opacity >= 0.9, where);
          assert.ok(Math.abs(top - row[0].top) < 4, where);
        });
        return row[0];
      });
      assert.ok(rows[1].top > rows[0].bottom, where);
      const [first, second] = rows.map(({ top, bottom }) => {
        return bottom - top;
      });
      assert.ok(Math.abs(first - second) < 1e-6, where);
      const [closing] = getLabels({ ...late, text: input.closingLabel });
      assert.ok(closing.opacity >= 0.9, where);
    });
  });
});
