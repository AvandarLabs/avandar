import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { CUE } from "../coordinationMotion/coordinationCues.constants";
import { getHandlerPose } from "../coordinationMotion/getHandlerPose";
import { getCoordinationPlan } from "../coordinationPlan/getCoordinationPlan";
import { COORDINATION_INPUTS, getCoordinationInput } from "./coordinationStage";
import {
  getMove,
  getOthers,
  getSlot,
  type Point,
} from "./readCoordinationFrame";
import type { Input } from "../CommunityCoordinationTable.schema";

type PlanInput = Pick<Input, "places" | "teams">;

/** The most a marker covers from its center, with its thickest outline. */
const MARKER = { x: 8.5, y: 10.5 } as const;
const LETTER_RADIUS = 9.5;
const PLACE_RADIUS = 25.5;

/** A repeatable source of random numbers from 0 to 1. */
function _makeRandom(seed: number): () => number {
  const state = { value: seed };
  return () => {
    state.value = (state.value + 0x6d2b79f5) | 0;
    const mixed = Math.imul(
      state.value ^ (state.value >>> 15),
      1 | state.value,
    );
    const more = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((more ^ (more >>> 14)) >>> 0) / 4294967296;
  };
}

type RandomOptions = {
  random: () => number;

  /** Whether places stand as close together as the schema lets them. */
  isTight: boolean;
};

/** Places 0.2 or more apart, often as close together as they may be. */
function _makePlaces({ random, isTight }: Readonly<RandomOptions>): Point[] {
  const count = 2 + Math.floor(random() * 3);
  return Array.from({ length: 300 }).reduce<Point[]>((places) => {
    const near = places[Math.floor(random() * places.length)];
    const angle = random() * Math.PI * 2;
    const place =
      isTight && near
        ? {
            x: near.x + 0.2001 * Math.cos(angle),
            y: near.y + 0.2001 * Math.sin(angle),
          }
        : { x: 0.15 + random() * 0.7, y: 0.15 + random() * 0.7 };
    const isValid =
      places.length < count &&
      [place.x, place.y].every((value) => {
        return value >= 0.15 && value <= 0.85;
      }) &&
      places.every((other) => {
        return Math.hypot(place.x - other.x, place.y - other.y) >= 0.2;
      });
    return isValid ? [...places, place] : places;
  }, []);
}

/** One random input that the schema accepts. */
function _makeInput({ random, isTight }: Readonly<RandomOptions>): PlanInput {
  const places = _makePlaces({ random, isTight }).map((place, index) => {
    return { ...place, id: String(index), label: "", requestLabel: "" };
  });
  const numTeams = 2 + Math.floor(random() * 3);
  const moving = Math.floor(random() * numTeams);
  const mate = (moving + 1 + Math.floor(random() * (numTeams - 1))) % numTeams;
  const origin = Math.floor(random() * places.length);
  const target =
    (origin + 1 + Math.floor(random() * (places.length - 1))) % places.length;
  return {
    places,
    teams: Array.from({ length: numTeams }, (_unused, index) => {
      const isAtOrigin = index === moving || index === mate;
      const place = isAtOrigin ? origin : Math.floor(random() * places.length);
      return {
        id: String(index),
        label: "",
        serviceLabel: "",
        initialPlaceId: String(place),
        agreedPlaceId: String(index === moving ? target : place),
      };
    }),
  };
}

/** Where every marker that stays has its place. */
function _getStanding(input: PlanInput): Point[] {
  const { index: moving } = getMove(input as Input);
  return input.teams.flatMap(({ initialPlaceId: placeId }, index) => {
    return index === moving
      ? []
      : [getSlot({ input: input as Input, placeId, index })];
  });
}

type PlanCheck = {
  input: PlanInput;

  /** Names the plan in a failure. */
  at: string;
};

/** Checks that every place letter can be read and told from the others. */
function _assertLetters({ input, at }: Readonly<PlanCheck>): void {
  const { index, team } = getMove(input as Input);
  const { letterPoints } = getCoordinationPlan(input);
  const markers = [
    ..._getStanding(input),
    ...[team.initialPlaceId, team.agreedPlaceId].map((placeId) => {
      return getSlot({ input: input as Input, placeId, index });
    }),
  ];
  letterPoints.forEach((letter, own) => {
    letterPoints.slice(own + 1).forEach((other) => {
      const gap = Math.hypot(letter.x - other.x, letter.y - other.y);
      assert.ok(gap >= LETTER_RADIUS * 2, `${at}: letters ${gap} apart`);
    });
    markers.forEach((marker) => {
      const gap = Math.hypot(
        Math.max(0, Math.abs(marker.x - letter.x) - MARKER.x),
        Math.max(0, Math.abs(marker.y - letter.y) - MARKER.y),
      );
      assert.ok(gap >= LETTER_RADIUS, `${at}: letter ${gap} from a marker`);
    });
    getOthers(input.places, own).forEach((place) => {
      const [x, y] = [340 + place.x * 270, 160 + place.y * 280];
      const gap = Math.hypot(letter.x - x, letter.y - y);
      assert.ok(
        // Between crowded places a letter may lean on the next outline.
        gap >= LETTER_RADIUS + PLACE_RADIUS - 3,
        `${at}: letter ${own} is ${gap} from another place`,
      );
    });
  });
}

/** Checks one planned way, from the marker's slot to the reserved one. */
function _assertWay({ input, at }: Readonly<PlanCheck>): void {
  const { index, team } = getMove(input as Input);
  const { carryPath } = getCoordinationPlan(input);
  const [from, to] = [team.initialPlaceId, team.agreedPlaceId].map(
    (placeId) => {
      return getSlot({ input: input as Input, placeId, index });
    },
  );
  [
    [carryPath[0], from],
    [carryPath[carryPath.length - 1], to],
  ].forEach(([point, slot]) => {
    assert.ok(Math.hypot(point.x - slot.x, point.y - slot.y) < 1e-6, at);
  });
  const standing = _getStanding(input);
  carryPath.forEach((point) => {
    assert.ok(point.x > 338 && point.x < 622, `${at}: stays on the table`);
    assert.ok(point.y > 145 && point.y < 440, `${at}: stays on the table`);
    standing.forEach((marker) => {
      const gap = Math.max(
        Math.abs(point.x - marker.x) - MARKER.x * 2,
        Math.abs(point.y - marker.y) - MARKER.y * 2,
      );
      assert.ok(gap >= -0.05, `${at}: ${gap} from a standing marker`);
    });
  });
}

/** Checks everything that is planned before a frame is drawn. */
function _assertPlan(check: Readonly<PlanCheck>): void {
  _assertWay(check);
  _assertLetters(check);
}

test("the planned way clears every standing marker on named inputs", () => {
  COORDINATION_INPUTS.forEach(({ id, input }) => {
    _assertPlan({ input, at: id });
  });
});

[false, true].forEach((isTight) => {
  test(`the planned way clears every standing marker on ${isTight ? "crowded" : "spread"} random plans`, () => {
    const random = _makeRandom(isTight ? 17 : 5);
    Array.from({ length: 700 }).forEach((_unused, step) => {
      const input = _makeInput({ random, isTight });
      if (input.places.length < 2) {
        return;
      }
      _assertPlan({ input, at: `plan ${step} ${JSON.stringify(input)}` });
    });
  });
});

test("the same places and teams always give the same plan", () => {
  COORDINATION_INPUTS.forEach(({ id, input }) => {
    assert.deepEqual(
      getCoordinationPlan(input),
      getCoordinationPlan(structuredClone(input)),
      id,
    );
    // Words, options and the order of nothing but words cannot steer it.
    const renamed = {
      ...input,
      teams: input.teams.map((team) => {
        return { ...team, serviceLabel: "Other words" };
      }),
      places: input.places.map((place) => {
        return { ...place, requestLabel: "Other words" };
      }),
    };
    assert.deepEqual(getCoordinationPlan(renamed), getCoordinationPlan(input));
    assert.ok(
      input.places.some(propEq("id", getMove(input).team.agreedPlaceId)),
    );
  });
});

test("a straight rod reaches the marker on a curve that ends over its target", () => {
  const plan = getCoordinationPlan(getCoordinationInput("default"));
  const { contact } = plan.grip;
  const [marker] = plan.carryPath;
  const pose = getHandlerPose({
    plan: { ...plan, grip: { contact, bend: contact, lean: 0 } },
    marker,
    getProgress: (from) => {
      return from < CUE.lift ? 1 + 1e-9 : 0;
    },
  });
  const distance = Math.hypot(
    pose.contact.x - marker.x - contact.x,
    pose.contact.y - marker.y - contact.y,
  );
  assert.ok(distance < 0.001, `the end is ${distance} away`);
});
