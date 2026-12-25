import assert from "node:assert/strict";
import test from "node:test";
import {
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  COORDINATION_INPUTS,
  COORDINATION_STAGE,
  getCoordinationInput,
} from "./coordinationStage";
import { drawAction, type DrawnAction } from "./drawAction";
import {
  getInkOf,
  getMove,
  getOthers,
  getPointsOnPaths,
  readCoordinationFrame,
  type CoordinationFrame,
} from "./readCoordinationFrame";
import type { Input } from "../CommunityCoordinationTable.schema";

const { draw, themeNames } = COORDINATION_STAGE;

/** The edges of the stage. */
const STAGE = { left: 0, right: 960, top: 0, bottom: 600 };

/** What the handler reaches onto the table with. */
const REACH = ["data-team-arm", "data-team-rod", "data-team-hand"];

/** Themes whose curves or lines could bring moving things too close. */
const CLOSE_THEMES = [
  "slowest-everything",
  "anticipating-travel",
  "thickest-lines",
];

/** Every small stretch that the handler's arm, rod and hand cover. */
function _getReach({ markup, ink }: Readonly<DrawnAction>) {
  const lines = REACH.flatMap((name) => {
    const own = getInkOf(ink, name);
    const reach = Math.max(
      0,
      ...getInkOf(ink, name).map(({ left, right, top, bottom }) => {
        return Math.min(right - left, bottom - top) / 2;
      }),
    );
    return own.length === 0
      ? []
      : getPointsOnPaths(markup, name).map(({ x, y }) => {
          const half = Math.min(2, reach);
          return {
            left: x - half,
            right: x + half,
            top: y - half,
            bottom: y + half,
          };
        });
  });
  return [...lines, ...getInkOf(ink, "data-team-hand")];
}

/** Checks the carried marker and what holds it against standing markers. */
function _assertClearOfStanding({
  input,
  id,
  drawn,
}: Readonly<{
  input: Input;
  id: string;
  drawn: readonly DrawnAction[];
}>): void {
  const { index } = getMove(input);
  drawn.forEach((frame) => {
    const { markers } = frame;
    const carried = markers[index];
    const reach = _getReach(frame);
    getOthers(markers, index).forEach((standing) => {
      const at = `${id} f${frame.frame}`;
      assert.ok(
        !isOverlapping(carried.box, standing.box),
        `${at}: the carried marker strikes marker ${standing.id}`,
      );
      assert.ok(
        !reach.some((part) => {
          return isOverlapping(part, standing.box);
        }),
        `${at}: the handler strikes marker ${standing.id}`,
      );
    });
  });
}

test("the carried marker and what holds it never strike a standing marker", () => {
  COORDINATION_INPUTS.forEach(({ id, input }) => {
    _assertClearOfStanding({ id, input, drawn: drawAction(input) });
  });
});

CLOSE_THEMES.forEach((themeName) => {
  test(`the way stays clear under ${themeName}`, () => {
    ["four-at-one-place", "occupied-target"].forEach((id) => {
      const input = getCoordinationInput(id);
      _assertClearOfStanding({
        id,
        input,
        drawn: drawAction(input, themeName),
      });
    });
  });
});

test("the carried marker crosses no place it has no business with", () => {
  ["default", "other-request", "changed", "occupied-target", "dense"].forEach(
    (id) => {
      const input = getCoordinationInput(id);
      const { index, team } = getMove(input);
      const others = input.places.filter((place) => {
        return ![team.initialPlaceId, team.agreedPlaceId].includes(place.id);
      });
      drawAction(input).forEach(({ frame, markers }) => {
        const { box } = markers[index];
        others.forEach((place) => {
          const [x, y] = [340 + place.x * 270, 160 + place.y * 280];
          const gap = Math.hypot(
            Math.max(0, box.left - x, x - box.right),
            Math.max(0, box.top - y, y - box.bottom),
          );
          assert.ok(gap >= 25, `${id} f${frame}: ${gap} from ${place.id}`);
        });
      });
    },
  );
});

themeNames.forEach((themeName) => {
  test(`the handler has left every mark on the table by frame 115 under ${themeName}`, () => {
    ["default", "dense", "corner-0.85-0.85"].forEach((id) => {
      const input = getCoordinationInput(id);
      const markup = draw({ input, frame: 115, themeName });
      const { ink } = readCoordinationFrame(markup);
      const own = REACH.flatMap((name) => {
        return getInkOf(ink, name);
      });
      const marks = ["data-team", "data-map-key", "data-place"].flatMap(
        (name) => {
          return getInkOf(ink, name);
        },
      );
      assert.ok(own.length > 0 && marks.length > 0);
      own.forEach((part) => {
        assert.ok(isInside(part, STAGE), `${id} leaves the stage`);
        marks.forEach((mark) => {
          assert.ok(
            !isOverlapping(part, mark),
            `${id}: ${JSON.stringify(part)} on ${JSON.stringify(mark)}`,
          );
        });
      });
    });
  });
});

test("everything painted stays on the stage and markers stand apart at the end", () => {
  themeNames.forEach((themeName) => {
    ["dense", "occupied-target"].forEach((id) => {
      const input = getCoordinationInput(id);
      [48, 77, 150].forEach((frame) => {
        const markup = draw({ input, frame, themeName });
        const { ink, markers } = readCoordinationFrame(markup);
        ink.forEach((part) => {
          assert.ok(isInside(part, STAGE), `${themeName} ${id} f${frame}`);
        });
        // A hand-drawn outline may wander over the edge it stands for.
        const straight =
          themeName.endsWith("rough-lines") || themeName === "wildest-lines"
            ? []
            : markers;
        straight.forEach((marker, index) => {
          straight.slice(index + 1).forEach((other) => {
            assert.ok(
              !isOverlapping(marker.box, other.box),
              `${themeName} ${id} f${frame}: ${marker.id} on ${other.id}`,
            );
          });
        });
      });
    });
  });
});
