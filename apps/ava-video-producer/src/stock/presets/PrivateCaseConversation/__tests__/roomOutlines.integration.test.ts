/** The rooms' outlines follow the theme and keep behind what moves. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { CONVERSATION_LAYOUT } from "../PrivateCaseConversation.constants";
import { getInkByData, getTheme, INPUTS, readFrame } from "./conversationStage";
import { getLetterBoxFromDrawnText } from "./getLetterBoxFromDrawnText";
import { isOverlapping, type Box } from "./getPaintedInkFromMarkup";
import { getSegmentsFromPath } from "./getSegmentsFromPath";

const ROOMS = ["meeting", "waiting"] as const;

[
  "classic",
  "avandar",
  "heavy-lines",
  "wildest-lines",
  "thickest-lines",
].forEach((themeName) => {
  (["door", "door-hidden"] as const).forEach((name) => {
    test(`no outline of a room runs across the door under ${themeName} (${name})`, () => {
      [0, 40, 66, 88, 90, 92, 96, 102, 109, 150].forEach((frame) => {
        const { ink } = readFrame({ frame, input: INPUTS[name], themeName });
        const door = getInkByData({ ink, name: "data-separator-shape" });
        assert.ok(door.length > 0, `f${frame}: no door`);
        const later = ink.slice(ink.indexOf(door[door.length - 1]) + 1);
        const outlines = getInkByData({ ink: later, name: "data-room" });
        outlines.forEach((outline) => {
          assert.ok(
            !door.some((part) => {
              return isOverlapping(part, outline);
            }),
            `f${frame}`,
          );
        });
      });
    });
  });
});

["classic", "heavy-lines", "wildest-lines", "thickest-lines"].forEach(
  (themeName) => {
    test(`the wall stands clear of both rooms under ${themeName}`, () => {
      const { ink } = readFrame({
        frame: 150,
        input: INPUTS.default,
        themeName,
      });
      const wall = getInkByData({ ink, name: "data-partition" }).filter(
        ({ data }) => {
          return !("data-separator-shape" in data);
        },
      );
      const rooms = ["data-room", "data-private-room"].flatMap((name) => {
        return getInkByData({ ink, name });
      });
      assert.ok(wall.length > 0 && rooms.length > 0);
      wall.forEach((part) => {
        assert.ok(
          !rooms.some((outline) => {
            return isOverlapping(part, outline);
          }),
        );
      });
    });
  },
);

/** From where to where each part of the closed wall reaches, without lines. */
function _getWallSpans(markup: string): Array<{ top: number; bottom: number }> {
  const [, partition] = markup.split("data-partition=");
  const wall = partition.slice(0, partition.indexOf("data-person"));
  const paths = [...wall.matchAll(/ d="([^"]+)"/g)].flatMap(([, d]) => {
    return d.split(/(?=M)/).map((line) => {
      return getSegmentsFromPath(line).flatMap(({ points }) => {
        return points.map(prop("y"));
      });
    });
  });
  const rects = [...wall.matchAll(/<rect[^>]*>/g)].map(([rect]) => {
    const [y, height] = ["y", "height"].map((name) => {
      return Number(rect.match(new RegExp(` ${name}="([^"]*)"`))![1]);
    });
    return [y, y + height];
  });
  return [...paths, ...rects].map((ys) => {
    return { top: Math.min(...ys), bottom: Math.max(...ys) };
  });
}

[
  "classic",
  "avandar",
  "heavy-lines",
  "rough-lines",
  "wildest-lines",
  "thickest-lines",
].forEach((themeName) => {
  (["default", "door"] as const).forEach((name) => {
    test(`the closed ${INPUTS[name].partition} leaves no gap in the wall under ${themeName}`, () => {
      const { markup } = readFrame({
        frame: 112,
        input: INPUTS[name],
        themeName,
      });
      const spans = _getWallSpans(markup).sort((one, other) => {
        return one.top - other.top;
      });
      assert.ok(spans.length >= 3);
      const { y, height } = CONVERSATION_LAYOUT.rooms.meeting;
      const end = spans.reduce((reached, { top, bottom }) => {
        assert.ok(top <= reached, `open from ${reached} to ${top}`);
        return Math.max(reached, bottom);
      }, y + 1.5);
      assert.ok(end >= y + height - 1.5);
    });
  });
});

["classic", "heavy-lines", "thickest-lines"].forEach((themeName) => {
  test(`the wall is no thicker than the door or screen in it under ${themeName}`, () => {
    (["default", "door"] as const).forEach((name) => {
      const { ink, separator } = readFrame({
        frame: 112,
        input: INPUTS[name],
        themeName,
      });
      const { left, right } = separator!;
      getInkByData({ ink, name: "data-partition" }).forEach((part) => {
        assert.ok(part.left >= left && part.right <= right, name);
      });
    });
  });
});

["classic", "bubble-wide-corners", "round-panel-corners"].forEach(
  (themeName) => {
    ROOMS.forEach((room) => {
      test(`no corner cuts into the ${room} room's name under ${themeName}`, () => {
        const input = INPUTS.loose;
        const { markup, texts } = readFrame({ frame: 150, input, themeName });
        const outline = markup.match(
          new RegExp(`<rect[^>]*data-room="${room}"[^>]*>`),
        )![0];
        const radius = Number(outline.match(/ rx="([^"]*)"/)?.[1]);
        const { x, y } = CONVERSATION_LAYOUT.rooms[room];
        // Both rooms have the same name in this input.
        const name = texts.find(({ label, left }) => {
          return label === input.roomLabels[room] && left > x;
        })!;
        const letters = getLetterBoxFromDrawnText(name);
        const [dx, dy] = [letters.left - x, letters.top - y];
        assert.ok(
          dx >= radius ||
            dy >= radius ||
            Math.hypot(radius - dx, radius - dy) < radius,
          `radius ${radius}`,
        );
      });
    });
  },
);

/** How wide the line down a room's left side is. */
function _getLineWidth({
  room,
  themeName,
}: Readonly<{ room: (typeof ROOMS)[number]; themeName: string }>): number {
  const { ink } = readFrame({ frame: 0, input: INPUTS.default, themeName });
  const sides = getInkByData({ ink, name: "data-room", value: room }).filter(
    ({ top, bottom }: Box) => {
      return bottom - top > 300;
    },
  );
  const { left, right } = sides[0];
  return Math.round((right - left) * 1000) / 1000;
}

ROOMS.forEach((room) => {
  test(`the ${room} room is drawn in the theme's finest line`, () => {
    assert.equal(_getLineWidth({ room, themeName: "classic" }), 1);
    assert.equal(_getLineWidth({ room, themeName: "heavy-lines" }), 3);
  });

  test(`the ${room} room has the theme's panel corners`, () => {
    const getRadius = (themeName: string): number => {
      const { markup } = readFrame({
        frame: 0,
        input: INPUTS.default,
        themeName,
      });
      const outline = markup.match(
        new RegExp(`<rect[^>]*data-room="${room}"[^>]*>`),
      );
      return Number(outline?.[0].match(/ rx="([^"]*)"/)?.[1]);
    };
    ["classic", "avandar"].forEach((themeName) => {
      const { panel } = getTheme(themeName).semantic.corner;
      assert.equal(getRadius(themeName), panel);
    });
  });
});
