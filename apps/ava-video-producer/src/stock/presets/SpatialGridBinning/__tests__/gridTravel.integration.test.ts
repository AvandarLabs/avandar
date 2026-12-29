import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getOrInsertCacheEntry } from "../../../caching/getOrInsertCacheEntry";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getClearance,
  getTokenTrack,
} from "../useGridScene/tokenPlan/clearanceHelpers";
import { getTokenPlan } from "../useGridScene/tokenPlan/getTokenPlan";
import {
  getTokensFromMarkup,
  GRID_INPUT_NAMES,
  GRID_INPUTS,
  gridStage,
  type Token,
} from "./gridStage";
import { getTokenRadius, listCoveredWords } from "./listCoveredWords";
import type { Input } from "../SpatialGridBinning.schema";

const { draw, getTheme, timingThemes } = gridStage;

/** One theme for every way tokens can set out and travel. */
const travelThemes = timingThemes.filter((name, index) => {
  const read = (themeName: string): string => {
    const { travel, staggerScale } = getTheme(themeName).semantic.motion;
    return JSON.stringify([travel, staggerScale]);
  };
  return timingThemes.map(read).indexOf(read(name)) === index;
});

type Step = { frame: number; x: number; y: number };

type DrawnFrame = { frame: number; tokens: Token[]; markup: string };

/** What was drawn for an input and a theme, as several tests look at it. */
const DRAWN = new Map<string, DrawnFrame[]>();

/** Every token on every quarter frame up to the last landing. */
function _getTokensByFrame({
  name,
  themeName,
}: Readonly<{
  name: keyof typeof GRID_INPUTS;
  themeName: string;
}>): DrawnFrame[] {
  const input = GRID_INPUTS[name];
  const to = 77 + 4 * (input.points.length - 1);
  return getOrInsertCacheEntry({
    cache: DRAWN,
    key: `${name} ${themeName}`,
    create: () => {
      return getQuarterFrames({ from: 47, to }).map((frame) => {
        const markup = draw({ frame, input, themeName });
        return { frame, markup, tokens: getTokensFromMarkup(markup) };
      });
    },
  });
}

/** The way of one token up to the frame it lands on. */
function _getPath({
  drawn,
  id,
  landing,
}: Readonly<{
  drawn: readonly DrawnFrame[];
  id: string;
  landing: number;
}>): Step[] {
  return drawn.flatMap(({ frame, tokens }) => {
    const token = tokens.find(propEq("id", id));
    return token && frame <= landing ? [{ frame, x: token.x, y: token.y }] : [];
  });
}

/** How far a token gets with each quarter frame of its path. */
function _getStepLengths(path: readonly Step[]): number[] {
  return path.slice(1).map(({ x, y }, index) => {
    return Math.hypot(x - path[index].x, y - path[index].y);
  });
}

(["default", "dense", "spread"] as const).forEach((name) => {
  test(`tokens leave their true place and land on their frame: ${name}`, () => {
    const { points } = GRID_INPUTS[name];
    travelThemes.forEach((themeName) => {
      const drawn = _getTokensByFrame({ name, themeName });
      points.forEach(({ id, x, y }, index) => {
        const where = `${themeName} ${index}`;
        const landing = 77 + 4 * index;
        const path = _getPath({ drawn, id, landing });
        const source = { x: 48 + x * 3.3, y: 164 + y * 3.3 };
        assert.deepEqual(path[0], { frame: 47, ...source }, where);
        assert.equal(path.at(-1)!.frame, landing, where);
        const lengths = _getStepLengths(path);
        const first = lengths.findIndex((length) => {
          return length > 0;
        });
        const leaving = path[first + 1].frame;
        assert.ok(leaving >= 48 && leaving <= 76.25, `${where} ${leaving}`);
        // It never stands still on the way, and does not leap to its place.
        assert.ok(Math.min(...lengths.slice(first)) > 0, where);
        const [before, atEnd] = lengths.slice(-2);
        assert.ok(atEnd <= 1.5 * before + 0.5, `${where} ${atEnd}`);
      });
    });
  });
});

/** A token on one frame, with the place it left or still stands on. */
type Traveler = Token & { index: number; state: string; source: Point };
type Point = { x: number; y: number };

function _getDistance([one, other]: readonly [Point, Point]): number {
  return Math.hypot(one.x - other.x, one.y - other.y);
}

/** Every token of a frame: waiting at its true place, moving, or counted. */
function _getTravelers({
  markup,
  input,
  frame,
}: Readonly<{ markup: string; input: Input; frame: number }>): Traveler[] {
  return getTokensFromMarkup(markup).map((token) => {
    const index = input.points.findIndex(({ id }) => {
      return id === token.id;
    });
    const { x, y } = input.points[index];
    const source = { x: 48 + x * 3.3, y: 164 + y * 3.3 };
    const isWaiting = _getDistance([token, source]) < 1e-6;
    const state = isWaiting ? "waiting" : "moving";
    const isCounted = frame >= 77 + 4 * index;
    return { ...token, index, source, state: isCounted ? "counted" : state };
  });
}

/**
 * The pairs of tokens with less than this between their middles. Points that
 * the input puts on one spot may cover each other there until they are apart.
 */
function _listClosePairs({
  travelers,
  least,
}: Readonly<{ travelers: readonly Traveler[]; least: number }>): string[] {
  return travelers.flatMap((one, order) => {
    return travelers.slice(order + 1).flatMap((other) => {
      const isAtRest = one.state === other.state && one.state !== "moving";
      const isSettingOut =
        _getDistance([one.source, other.source]) < least &&
        [one, other].some((token) => {
          return _getDistance([token, token.source]) < least;
        });
      const distance = _getDistance([one, other]);
      return isAtRest || isSettingOut || distance >= least
        ? []
        : [`${one.index + 1} ${other.index + 1}: ${distance.toFixed(1)}`];
    });
  });
}

GRID_INPUT_NAMES.forEach((name) => {
  test(`tokens on their way pass no word and no other token: ${name}`, () => {
    const input = GRID_INPUTS[name];
    const last = 77 + 4 * (input.points.length - 1);
    ["classic", "inter-studio", "classic-type-96-spaced-0.4"].forEach(
      (themeName) => {
        const quarters = getQuarterFrames({ from: 47, to: last + 1 });
        const frames = quarters.filter((frame) => {
          return themeName === "classic" || Number.isInteger(frame);
        });
        frames.forEach((frame) => {
          const where = `${themeName} ${name} f${frame}`;
          const markup = draw({ frame, input, themeName });
          assert.deepEqual(listCoveredWords(markup), [], where);
          const least = 2 * getTokenRadius(markup);
          const travelers = _getTravelers({ markup, input, frame });
          assert.deepEqual(_listClosePairs({ travelers, least }), [], where);
        });
      },
    );
  });
});

(["default", "dense", "thirds", "five", "spread"] as const).forEach((name) => {
  test(`no curve hides a number under another token: ${name}`, () => {
    const input = GRID_INPUTS[name];
    travelThemes.forEach((themeName) => {
      _getTokensByFrame({ name, themeName }).forEach(({ frame, markup }) => {
        const where = `${themeName} ${name} f${frame}`;
        const travelers = _getTravelers({ markup, input, frame });
        // The other disc, and half of a number of one line.
        const least = getTokenRadius(markup) + 6;
        assert.deepEqual(_listClosePairs({ travelers, least }), [], where);
      });
    });
  });
});

test("a token that was just counted is never covered in a full box", () => {
  (["dense", "five"] as const).forEach((name) => {
    const input = GRID_INPUTS[name];
    const last = 77 + 4 * (input.points.length - 1);
    getQuarterFrames({ from: 77, to: last }).forEach((frame) => {
      const markup = draw({ frame, input });
      const travelers = _getTravelers({ markup, input, frame });
      const counted = travelers.filter(({ state }) => {
        return state === "counted";
      });
      const latest = Math.floor((frame - 77) / 4);
      const where = `${name} f${frame}`;
      assert.deepEqual(
        counted.map(({ index }) => {
          return index;
        }),
        [latest],
        where,
      );
      travelers.forEach((token) => {
        const isApart =
          token.state === "counted" ||
          _getDistance([token, counted[0]]) > 2 * getTokenRadius(markup);
        assert.ok(isApart, `${where} ${token.index + 1}`);
      });
    });
  });
});

test("no token hides another one wherever points may lie", () => {
  let seed = 5;
  const getRandom = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const { easing } = gridStage.getMotion("classic").travel;
  Array.from({ length: 150 }).forEach(() => {
    const size = getRandom() < 0.5 ? 2 : 3;
    const numPoints = 2 + Math.floor(getRandom() * 11);
    const input: Input = {
      ...GRID_INPUTS.default,
      grid: { columns: size, rows: size },
      points: Array.from({ length: numPoints }, (_, index) => {
        return {
          id: String(index),
          x: getRandom() * 100,
          y: getRandom() * 100,
        };
      }),
    };
    const frames = getQuarterFrames({ from: 48, to: 73 + 4 * numPoints });
    const tracks = getTokenPlan({ input, easing }).map((token) => {
      return getTokenTrack({ token, frames });
    });
    tracks.forEach((one, index) => {
      tracks.slice(index + 1).forEach((other) => {
        const clearance = getClearance([one, other]);
        assert.ok(clearance > 9, `${clearance} ${JSON.stringify(input)}`);
      });
    });
  });
});
