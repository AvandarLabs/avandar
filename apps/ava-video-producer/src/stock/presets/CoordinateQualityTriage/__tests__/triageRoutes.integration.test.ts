import assert from "node:assert/strict";
import test from "node:test";
import { makeVideoMotionFromTokens } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { getDeparturesFromPlans } from "../getDeparturesFromPlans";
import {
  getTriageLayoutFromInput,
  type TriageLayout,
} from "../getTriageLayoutFromInput";
import { makeCoordinateTriageFromInputAndFrame } from "../makeCoordinateTriageFromInputAndFrame";
import { getLanding, TRIAGE_INPUTS, triageStage } from "./triageStage";
import type { Input } from "../CoordinateQualityTriage.schema";

type Point = { x: number; y: number };
type Rows = Input["rows"];

const { getTheme, timingThemes } = triageStage;
/** Two keys touch when their middles are closer than this. */
const KEY_WIDTH = 18;
const BUILT_IN = ["classic", "avandar", "figtree-studio", "inter-studio"];
type Curve = (progress: number) => number;

/** The curve that keys travel on in a theme. */
function _getCurveFromTheme(themeName: string): Curve {
  return makeVideoMotionFromTokens(getTheme(themeName).semantic.motion).travel
    .easing;
}

/** One theme for every curve that keys can travel on. */
const CURVES = [
  ...new Map(
    timingThemes.map((themeName) => {
      const curve = _getCurveFromTheme(themeName);
      const shape = [0.1, 0.25, 0.5, 0.75, 0.9].map(curve).join(" ");
      return [shape, { themeName, curve }] as const;
    }),
  ).values(),
];

function _getDistance([one, other]: readonly [Point, Point]): number {
  return Math.hypot(one.x - other.x, one.y - other.y);
}

/** Numbers that look random and are the same on every run. */
function _makeRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

/** Rows all over the world, bunched up, on few places or with errors. */
function _getRandomRows(seed: number): Rows {
  const random = _makeRandom(seed * 7919 + 1);
  const spread = [1, 0.2, 0.05][seed % 3];
  const [north, east] = [random() * 2 - 1, random() * 2 - 1];
  const getCoordinate = ({
    limit,
    middle,
  }: Readonly<{ limit: number; middle: number }>): number => {
    const share = middle + spread * (random() * 2 - 1);
    const value = limit * Math.max(-1, Math.min(1, share));
    // Some seeds round to few places, so that rows meet at one.
    return seed % 4 === 0 ? Math.round(value / 30) * 30 : value;
  };
  return Array.from({ length: 6 }, (_, index) => {
    const isWrong = seed % 5 === 0 && random() < 0.5;
    const latitude = getCoordinate({ limit: 90, middle: north });
    return {
      id: `row ${index}`,
      latitude: isWrong ? [null, "x", 91][index % 3] : latitude,
      longitude: getCoordinate({ limit: 180, middle: east }),
    };
  });
}

/** Where all keys are on each frame, each one only once it has left. */
function _getShots({
  layout,
  curve,
  frames,
}: Readonly<{
  layout: TriageLayout;
  curve: Curve;
  frames: readonly number[];
}>) {
  const departures = getDeparturesFromPlans({
    plans: layout.rows,
    easing: curve,
  });
  return frames.map((frame) => {
    const { rows } = makeCoordinateTriageFromInputAndFrame({
      ...{ layout, departures, easing: curve, frame },
    });
    return { frame, rows };
  });
}

/** Every pair of keys that touch on one of the frames. */
function _listTouches(shots: ReturnType<typeof _getShots>): string[] {
  return shots.flatMap(({ frame, rows }) => {
    const moving = rows.filter(({ hasLeft }) => {
      return hasLeft;
    });
    return moving.flatMap(({ index, key }) => {
      const others = moving.filter((other) => {
        return other.index > index;
      });
      const sources = rows.filter((other) => {
        return other.index !== index;
      });
      return [
        ...others.map((other) => {
          return { row: other.index, at: other.key };
        }),
        ...sources.map((source) => {
          return { row: source.index, at: { x: 450, y: source.route[0].y } };
        }),
      ]
        .filter(({ at }) => {
          return _getDistance([key, at]) < KEY_WIDTH;
        })
        .map(({ row }) => {
          return `f${frame} ${index} on ${row}`;
        });
    });
  });
}

/** An input's keys that touch under a curve, on every quarter frame. */
function _listTouchesOfRows({
  rows,
  curve,
}: Readonly<{ rows: Rows; curve: Curve }>) {
  const frames = getQuarterFrames({ from: 50, to: getLanding(rows.length) });
  const layout = getTriageLayoutFromInput({ rows });
  return _listTouches(_getShots({ layout, curve, frames }));
}

test("no key touches another one on any quarter frame, under any curve", () => {
  Object.entries(TRIAGE_INPUTS).forEach(([name, input]) => {
    // Six keys in one tray lie in two layers, which has a test of its own.
    if (name === "sixInOneTray") {
      return;
    }
    CURVES.forEach(({ themeName, curve }) => {
      const touches = _listTouchesOfRows({ rows: input.rows, curve });
      assert.deepEqual(touches, [], `${name} ${themeName}`);
    });
  });
});

test("the fifth and sixth key of one tray leave every number before them free", () => {
  const { rows } = TRIAGE_INPUTS.sixInOneTray;
  const { rows: plans } = getTriageLayoutFromInput({ rows });
  const seats = plans.map(({ route }) => {
    return route[route.length - 1];
  });
  seats.forEach((seat, index) => {
    seats.slice(index + 1).forEach((other) => {
      // A number is less than 9 units wide and high.
      assert.ok(_getDistance([seat, other]) > 13, `${index}`);
    });
  });
});

test("a key's last step is no jump, and it arrives on its landing frame", () => {
  BUILT_IN.forEach((themeName) => {
    const curve = _getCurveFromTheme(themeName);
    const layout = getTriageLayoutFromInput(TRIAGE_INPUTS.default);
    layout.rows.forEach(({ index, landsAt, route }) => {
      const frames = [3, 2, 1, 0].map((before) => {
        return landsAt - before;
      });
      const path = _getShots({ layout, curve, frames }).map(({ rows }) => {
        return rows[index].key;
      });
      const [, before, last] = path.slice(1).map((key, step) => {
        return _getDistance([key, path[step]]);
      });
      assert.ok(last <= 1.5 * before, `${themeName} ${index}`);
      assert.deepEqual(path[3], route[route.length - 1]);
    });
  });
});

test("any six rows get seats, ways and leaders that keep clear of each other", () => {
  const { curve } = CURVES[0];
  Array.from({ length: 150 }, (_, index) => {
    return index + 1;
  }).forEach((seed) => {
    const rows = _getRandomRows(seed);
    const { rows: plans } = getTriageLayoutFromInput({ rows });
    const plotted = plans.filter(({ onMap }) => {
      return onMap !== undefined;
    });
    plotted.forEach(({ index, route }) => {
      const seat = route[route.length - 1];
      const isInMap =
        seat.x >= 59 && seat.x <= 381 && seat.y >= 189 && seat.y <= 381;
      assert.ok(isInMap, `seed ${seed} row ${index} is on the map`);
      plotted.forEach(({ onMap }) => {
        const gap = _getDistance([seat, onMap!.point]);
        assert.ok(gap >= 15.5, `seed ${seed} row ${index} covers a point`);
      });
    });
    const touches = _listTouchesOfRows({ rows, curve });
    assert.deepEqual(touches, [], `seed ${seed} ${JSON.stringify(rows)}`);
  });
});
