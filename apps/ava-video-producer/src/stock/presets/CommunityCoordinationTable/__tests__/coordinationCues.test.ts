import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  CONTACT_FRAME,
  COORDINATION_INPUTS,
  COORDINATION_STAGE,
  getCoordinationInput,
} from "./coordinationStage";
import {
  getInkOf,
  getMove,
  getOthers,
  getSlot,
  readCoordinationFrame,
} from "./readCoordinationFrame";
import type { Input } from "../CommunityCoordinationTable.schema";

const { draw, themeNames } = COORDINATION_STAGE;

/** The first and the last frame on which the marker is in the air. */
const TRANSIT = { from: 49, to: CONTACT_FRAME - 0.25 } as const;

/** The part of a frame that belongs to one request. */
function _getRequest({
  markup,
  id,
}: Readonly<Record<"markup" | "id", string>>): string {
  const start = markup.indexOf(`<g data-request="${id}"`);
  assert.ok(start >= 0, `request ${id} is painted`);
  const rest = markup.slice(start);
  const end = rest.slice(1).search(/<g data-(request|team-legend)="/);
  return rest.slice(0, end + 1);
}

/** Whether a text is painted anywhere on a frame. */
function _hasText({
  markup,
  label,
}: Readonly<Record<"markup" | "label", string>>): boolean {
  return getDrawnStockPaintFromMarkup(markup).texts.some((text) => {
    return text.label === label;
  });
}

/** What one frame says about the plan: marker, row, header and captions. */
function _getState({
  input,
  frame,
  themeName,
}: Readonly<{ input: Input; frame: number; themeName?: string }>) {
  const markup = draw({ input, frame, themeName });
  const { index, team } = getMove(input);
  const { markers, rows } = readCoordinationFrame(markup);
  const { x, y } = markers[index];
  const slot = getSlot({ input, placeId: team.agreedPlaceId, index });
  return {
    isAtTarget: Math.hypot(x - slot.x, y - slot.y) < 1e-6,
    rowPlace: rows[index].place,
    isAgreed: _hasText({ markup, label: input.planLabels.agreed }),
    isInitial: _hasText({ markup, label: input.planLabels.initial }),
    numOpen: [...markup.matchAll(/data-unassigned-caption=/g)].length,
  };
}

themeNames.forEach((themeName) => {
  test(`marker, row, header and open captions change on one frame under ${themeName}`, () => {
    ["default", "changed", "four-at-one-place"].forEach((id) => {
      const input = getCoordinationInput(id);
      const { team } = getMove(input);
      const isNamed = input.planLabels.initial !== input.planLabels.agreed;
      const numOpen = input.places.filter((place) => {
        return !input.teams.some(({ agreedPlaceId }) => {
          return agreedPlaceId === place.id;
        });
      }).length;
      [48, 104, 104.75].forEach((frame) => {
        const state = _getState({ input, frame, themeName });
        assert.equal(state.isAtTarget, false, `${id} f${frame}`);
        assert.equal(
          state.rowPlace,
          frame === 48 ? team.initialPlaceId : undefined,
          `${id} f${frame}`,
        );
        assert.equal(state.isInitial, true, `${id} f${frame}`);
        assert.equal(state.isAgreed && isNamed, false, `${id} f${frame}`);
        assert.equal(state.numOpen, 0, `${id} f${frame}`);
      });
      [105, 106, 150].forEach((frame) => {
        assert.deepEqual(
          _getState({ input, frame, themeName }),
          {
            isAtTarget: true,
            rowPlace: team.agreedPlaceId,
            isAgreed: true,
            isInitial: !isNamed,
            numOpen: input.showUnassignedRequests ? numOpen : 0,
          },
          `${id} f${frame}`,
        );
      });
    });
  });
});

test("the moved row keeps its words and names no place while the marker is in the air", () => {
  COORDINATION_INPUTS.forEach(({ id, input }) => {
    const { index, team } = getMove(input);
    [TRANSIT.from, 60, 77, 95, TRANSIT.to].forEach((frame) => {
      const markup = draw({ input, frame });
      const { rows } = readCoordinationFrame(markup);
      const at = `${id} f${frame}`;
      assert.equal(rows[index].place, undefined, at);
      assert.doesNotMatch(rows[index].markup, /data-assignment-key/, at);
      assert.ok(rows[index].markup.includes(`aria-label="${team.label}"`), at);
      assert.ok(
        rows[index].markup.includes(`aria-label="${team.serviceLabel}"`),
        at,
      );
      assert.equal(
        [...markup.matchAll(/data-transit-sign/g)].length,
        1,
        `${at}: one row shows the lifted sign`,
      );
      getOthers(rows, index).forEach((row) => {
        const own = input.teams.find((other) => {
          return other.id === row.id;
        });
        assert.equal(row.place, own?.initialPlaceId, at);
      });
    });
    [48, CONTACT_FRAME].forEach((frame) => {
      assert.doesNotMatch(draw({ input, frame }), /data-transit-sign/);
    });
  });
});

test("one marker leaves its slot after frame 48 and never moves back", () => {
  COORDINATION_INPUTS.forEach(({ id, input }) => {
    const { index } = getMove(input);
    const { markers: before } = readCoordinationFrame(
      draw({ input, frame: 0 }),
    );
    const { markers: ready } = readCoordinationFrame(
      draw({ input, frame: 48 }),
    );
    assert.deepEqual(ready, before, `${id}: all markers in place`);
    [TRANSIT.from, 55, 70, 85, 100, 105, 150].forEach((frame) => {
      const { markers } = readCoordinationFrame(draw({ input, frame }));
      markers.forEach((marker, other) => {
        const hasMoved =
          Math.hypot(marker.x - before[other].x, marker.y - before[other].y) >
          1;
        assert.equal(
          hasMoved,
          other === index && frame > 50,
          `${id} f${frame} marker ${other}`,
        );
      });
    });
  });
});

themeNames.forEach((themeName) => {
  test(`only the target's key and dock light up, once and after the tap, under ${themeName}`, () => {
    const input = getCoordinationInput("other-request");
    const { team } = getMove(input);
    const light = getQuarterFrames({ from: 24, to: 64 }).map((frame) => {
      const { ink } = readCoordinationFrame(draw({ input, frame, themeName }));
      const lit = getInkOf(ink, "data-prompt-light");
      lit.forEach(({ data }) => {
        assert.equal(data["data-prompt-light"], team.agreedPlaceId);
      });
      return {
        frame,
        level: Math.max(
          0,
          ...lit.map(({ opacity }) => {
            return opacity;
          }),
        ),
      };
    });
    light.forEach(({ frame, level }, step) => {
      const last = light[Math.max(0, step - 1)].level;
      if (frame < 33 || frame >= 60) {
        assert.equal(level, 0, `f${frame}`);
      } else if (frame <= 48) {
        assert.ok(level >= last, `f${frame} brightens`);
      } else {
        assert.ok(level <= last, `f${frame} fades`);
      }
    });
    const [tapped, ready] = [33, 48].map((frame) => {
      return light.find((step) => {
        return step.frame === frame;
      })?.level;
    });
    assert.ok(tapped && tapped > 0, "the tap lights it");
    assert.equal(ready, 1, "it is fully lit before the lift");
  });
});

test("requests keep their outline and words from the first to the last frame", () => {
  COORDINATION_INPUTS.forEach(({ id, input }) => {
    const shown = { ...input, showUnassignedRequests: false };
    input.places.forEach((place) => {
      const before = _getRequest({
        markup: draw({ input: shown, frame: 12 }),
        id: place.id,
      });
      [36, 48, 70, 105, 150].forEach((frame) => {
        assert.equal(
          _getRequest({ markup: draw({ input: shown, frame }), id: place.id }),
          before,
          `${id} f${frame}`,
        );
      });
    });
  });
});

test("nothing tells an open request from an answered one but its caption", () => {
  const input = { ...getCoordinationInput("default") };
  const { ink } = readCoordinationFrame(draw({ input, frame: 150 }));
  const outlines = getInkOf(ink, "data-request-card");
  assert.ok(outlines.length >= input.places.length);
  const looks = outlines.map(({ color, opacity }) => {
    return `${color} ${opacity}`;
  });
  assert.equal(new Set(looks).size, 1, looks.join(", "));
});

themeNames.forEach((themeName) => {
  test(`the opening and the result stand still under ${themeName}`, () => {
    ["default", "dense"].forEach((id) => {
      const input = getCoordinationInput(id);
      const [opening, result] = [
        [0, 12, 20, 27.75],
        [116, 120.25, 135, 150, 167],
      ].map((frames) => {
        return new Set(
          frames.map((frame) => {
            return draw({ input, frame, themeName });
          }),
        );
      });
      assert.equal(opening.size, 1, `${id}: nothing moves before the tap`);
      assert.equal(result.size, 1, `${id}: nothing moves after frame 115`);
    });
  });
});
