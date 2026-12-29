import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { registerStockPresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { ClassroomAccessRearrangement } from "./ClassroomAccessRearrangement";
import { classroomAccessRearrangementContract as contract } from "./ClassroomAccessRearrangement.contract";
import {
  DEFAULT_INPUT,
  minimumInput,
  denseInput,
  changedInput,
  fixtures,
  invalidInputs,
} from "./ClassroomAccessRearrangement.fixtures";
import { inputSchema, type Input } from "./ClassroomAccessRearrangement.schema";
import type { PresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";

type ParticipantTableGeometryOptions = Readonly<{
  x: Readonly<ClearsTableOptions>["x"];
  left: Readonly<ClearsTableOptions>["left"];
  y: Readonly<ClearsTableOptions>["y"];
  top: Readonly<ClearsTableOptions>["top"];
  right: Readonly<ClearsTableOptions>["right"];
  bottom: Readonly<ClearsTableOptions>["bottom"];
  angle: Readonly<ClearsTableOptions>["angle"];
}>;

function _makeParticipantTableGeometry({
  x,
  left,
  y,
  top,
  right,
  bottom,
  angle,
}: ParticipantTableGeometryOptions): {
  corners: number[][];
  cosine: number;
  sine: number;
  table: number[][];
} {
  const corners = [
    [x + left, y + top],
    [x + right, y + top],
    [x + right, y + bottom],
    [x + left, y + bottom],
  ];
  const cosine = Math.cos((angle * Math.PI) / 180),
    sine = Math.sin((angle * Math.PI) / 180);
  const table = [
    [-96, -36],
    [96, -36],
    [96, 36],
    [-96, 36],
  ].map(([horizontal, vertical]) => {
    return [
      380 + horizontal * cosine - vertical * sine,
      370 + horizontal * sine + vertical * cosine,
    ];
  });
  return { corners, cosine, sine, table };
}

function _render({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): string {
  return renderToStaticMarkup(
    createElement(
      "svg",
      {},
      createElement(ClassroomAccessRearrangement, {
        frame,
        input,
        accent: "#79d5bd",
        background: "#101720",
        id: "packet16",
      }),
    ),
  );
}
test("The same learners enter the common activity after furniture changes", () => {
  const setup = _render({ frame: 24, input: DEFAULT_INPUT });
  const hold = _render({ frame: 150, input: DEFAULT_INPUT });
  assert.equal([...hold.matchAll(/data-classroom-learner=/g)].length, 4);
  assert.notEqual(
    setup.match(/data-desks="[^"]+"/)?.[0],
    hold.match(/data-desks="[^"]+"/)?.[0],
  );
  DEFAULT_INPUT.learners.forEach(({ id }) => {
    return assert.ok(hold.includes(`data-classroom-learner="${id}"`));
  });
});

/** The room is as the learners will use it, and has its new name. */
const SETTLED = 70;

function _getVisibleTexts({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): string[] {
  return [
    input.activity.label,
    input.activity.boardText,
    frame < SETTLED ? input.phaseLabels.before : input.phaseLabels.after,
    input.caption,
    ...input.learners.map(prop("label")),
    ...(frame < SETTLED ? [] : input.adaptations.map(prop("label"))),
  ];
}
const options = {
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  contract,
  render: _render,
  excludedTextFields: ["id", "movementIcon", "kind", "resolvedLayout"],
  getVisibleTexts: _getVisibleTexts,
  textFrames: [24, 70, 150],
} satisfies PresetAssertions<Input>;
registerStockPresetAssertions(options);
registerStockTextLayoutAssertions(options);

/** A figure with its number beside the head, line widths included. */
const BODY = { left: -17, right: 22, top: -24, bottom: 27 };

function _positions(markup: string): number[][] {
  return [
    ...markup.matchAll(
      /data-classroom-learner="[^"]*" data-mobility="[^"]*" transform="translate\(([-\d.]+) ([-\d.]+)\)"/g,
    ),
  ].map((match) => {
    return [Number(match[1]), Number(match[2])];
  });
}
test("all mobility identities finish inside the same activity in both layouts", () => {
  (["shared-circle", "open-horseshoe"] as const).forEach((resolvedLayout) => {
    return [true, false].forEach((showApproachTrace) => {
      const input = { ...denseInput, resolvedLayout, showApproachTrace };
      const markup = _render({ frame: 150, input: input });
      _positions(markup).forEach(([x, y]) => {
        return assert.ok(
          x + BODY.left >= 155 &&
            x + BODY.right <= 605 &&
            y + BODY.top >= 240 &&
            y + BODY.bottom <= 495,
        );
      });
      input.learners.forEach((learner) => {
        return assert.ok(
          markup.includes(
            `data-classroom-learner="${learner.id}" data-mobility="${learner.movementIcon}"`,
          ),
        );
      });
      assert.equal(
        markup.includes('data-approach-trace="true"'),
        showApproachTrace,
      );
    });
  });
  assert.notDeepEqual(
    _positions(_render({ frame: 150, input: denseInput })),
    _positions(
      _render({
        frame: 150,
        input: { ...denseInput, resolvedLayout: "open-horseshoe" },
      }),
    ),
  );
});
test("unselected surfaces remain unchanged while desks physically open", () => {
  const setup = _render({ frame: 24, input: changedInput }),
    hold = _render({ frame: 150, input: changedInput });
  assert.match(
    hold,
    /data-shared-table="false" transform="translate\(380 370\) rotate\(-12\)"/,
  );
  assert.match(
    setup,
    /data-shared-table="false" transform="translate\(380 370\) rotate\(-12\)"/,
  );
  assert.match(hold, /data-board-adaptation="false"/);
  const desks = (markup: string) => {
    return [
      ...markup.matchAll(/data-desk="\d" x="([-.\d]+)" y="([-.\d]+)"/g),
    ].map((match) => {
      return match.slice(1);
    });
  };
  assert.notDeepEqual(desks(setup), desks(hold));
});
test("participant routes clear desks and retain separate full body and key envelopes", () => {
  (["shared-circle", "open-horseshoe"] as const).forEach((resolvedLayout) => {
    return [
      denseInput,
      { ...denseInput, adaptations: minimumInput.adaptations },
    ].forEach((fixture) => {
      const input = { ...fixture, resolvedLayout };
      Array.from({ length: 242 }, (_, index) => {
        return index / 2;
      }).forEach((frame) => {
        const markup = _render({ frame: frame, input: input }),
          positions = _positions(markup);
        const desks = [
          ...markup.matchAll(
            /data-desk="\d" x="([-.\d]+)" y="([-.\d]+)" width="88" height="42"/g,
          ),
        ].map((match) => {
          return [Number(match[1]), Number(match[2])];
        });
        positions.forEach(([x, y], index) => {
          assert.ok(
            x + BODY.left >= 40 &&
              x + BODY.right < 735 &&
              y + BODY.top >= 100 &&
              y + BODY.bottom < 500,
          );
          desks.forEach(([deskX, deskY]) => {
            return assert.ok(
              x + BODY.right < deskX - 1 ||
                x + BODY.left > deskX + 89 ||
                y + BODY.bottom < deskY - 1 ||
                y + BODY.top > deskY + 43,
              `frame ${frame} learner ${index}: desk collision`,
            );
          });
          positions.slice(index + 1).forEach(([otherX, otherY]) => {
            return assert.ok(
              Math.abs(x - otherX) >= BODY.right - BODY.left ||
                Math.abs(y - otherY) >= BODY.bottom - BODY.top,
              `frame ${frame} learners ${index}: envelopes merge`,
            );
          });
        });
      });
    });
  });
});
test("furniture and participant joins remain continuous at fractional frames", () => {
  (["shared-circle", "open-horseshoe"] as const).forEach((resolvedLayout) => {
    return [33, 53, 65, 70, 76, 81, 82, 84, 88, 90, 96, 104, 112, 119].forEach(
      (frame) => {
        const before = _positions(
          _render({
            frame: frame - 0.001,
            input: { ...denseInput, resolvedLayout },
          }),
        );
        _positions(
          _render({
            frame: frame + 0.001,
            input: { ...denseInput, resolvedLayout },
          }),
        ).forEach(([x, y], index) => {
          return assert.ok(
            Math.hypot(x - before[index][0], y - before[index][1]) < 0.5,
          );
        });
      },
    );
  });
});
/** Inputs for clearsTable. */
type ClearsTableOptions = {
  x: number;
  y: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  angle: number;
};

function _clearsTable({
  x,
  y,
  left,
  right,
  top,
  bottom,
  angle,
}: Readonly<ClearsTableOptions>): boolean {
  const { corners, cosine, sine, table } = _makeParticipantTableGeometry({
    x,
    left,
    y,
    top,
    right,
    bottom,
    angle,
  });
  return [
    [1, 0],
    [0, 1],
    [cosine, sine],
    [-sine, cosine],
  ].some(([axisX, axisY]) => {
    const personProjection = corners.map(([horizontal, vertical]) => {
        return horizontal * axisX + vertical * axisY;
      }),
      tableProjection = table.map(([horizontal, vertical]) => {
        return horizontal * axisX + vertical * axisY;
      });
    return (
      Math.max(...personProjection) < Math.min(...tableProjection) ||
      Math.max(...tableProjection) < Math.min(...personProjection)
    );
  });
}
test("body strokes and identity keys clear the selected or unchanged shared table", () => {
  (["shared-circle", "open-horseshoe"] as const).forEach((resolvedLayout) => {
    return [true, false].forEach((hasTable) => {
      const input = {
        ...denseInput,
        resolvedLayout,
        adaptations: hasTable
          ? denseInput.adaptations
          : minimumInput.adaptations,
      };
      Array.from({ length: 77 }, (_, index) => {
        return 82 + index / 2;
      }).forEach((frame) => {
        return _positions(_render({ frame: frame, input: input })).forEach(
          ([x, y], index) => {
            assert.ok(
              _clearsTable({ x, y, ...BODY, angle: hasTable ? 0 : -12 }),
              `${frame}: learner ${index} crosses shared table`,
            );
          },
        );
      });
    });
  });
});
