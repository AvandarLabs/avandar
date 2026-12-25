import assert from "node:assert/strict";
import {
  getPaintedInkFromMarkup,
  getUnion,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import type { Input } from "../CommunityCoordinationTable.schema";

/** A point on the 960 by 600 stage. */
export type Point = { x: number; y: number };

/** One team marker as it is painted. */
type DrawnMarker = Point & { id: string; box: Box; lines: Ink[] };

/** One row of the assignment list. */
type DrawnRow = {
  id: string;
  place: string | undefined;
  markup: string;
};

/** What the table tests compare, read back from one drawn frame. */
export type CoordinationFrame = {
  ink: Ink[];
  markers: DrawnMarker[];
  rows: DrawnRow[];
  /** The shoulders of the representative and of the handler. */
  people: Point[];
  /** What touches the carried marker, and what touches a request card. */
  teamHand: Point;
  communityHand: Point;
};

/** Which team an input moves, and where it goes. */
export function getMove(input: Input): {
  index: number;
  team: Input["teams"][number];
} {
  const index = input.teams.findIndex((team) => {
    return team.initialPlaceId !== team.agreedPlaceId;
  });
  return { index, team: input.teams[index] };
}

/** Every item of a list but the one at an index. */
export function getOthers<T>(items: readonly T[], index: number): T[] {
  return items.filter((_item, other) => {
    return other !== index;
  });
}

/** The spot of a team's marker at a place, one corner for every team. */
export function getSlot({
  input,
  placeId,
  index,
}: Readonly<{ input: Input; placeId: string; index: number }>): Point {
  const place = input.places.find(({ id }) => {
    return id === placeId;
  });
  assert.ok(place);
  return {
    x: 340 + place.x * 270 + (index % 2 === 0 ? -8.5 : 8.5),
    y: 160 + place.y * 280 + (index < 2 ? -10.5 : 10.5),
  };
}

/** The ink painted inside elements that carry a data attribute. */
export function getInkOf(ink: readonly Ink[], name: string): Ink[] {
  return ink.filter(({ data }) => {
    return data[name] !== undefined;
  });
}

/** Reads the center of the one circle that carries a data attribute. */
function _readCircle({
  markup,
  name,
}: Readonly<Record<"markup" | "name", string>>): Point {
  const tag = markup.match(new RegExp(`<circle\\b[^>]*\\b${name}\\b[^>]*>`));
  assert.ok(tag, `${name} is painted`);
  const [x, y] = ["cx", "cy"].map((axis) => {
    return Number(tag[0].match(new RegExp(`\\s${axis}="([^"]+)"`))?.[1]);
  });
  return { x, y };
}

/** Points close together along every straight path with a data attribute. */
export function getPointsOnPaths(markup: string, name: string): Point[] {
  return [
    ...markup.matchAll(new RegExp(`<path\\b[^>]*\\b${name}\\b[^>]*>`, "g")),
  ].flatMap(([tag]) => {
    const d = tag.match(/\sd="([^"]+)"/)?.[1] ?? "";
    const joints = [...d.matchAll(/[ML]([-\d.e]+) ([-\d.e]+)/g)].map(
      ([, x, y]) => {
        return { x: Number(x), y: Number(y) };
      },
    );
    return joints.slice(1).flatMap((to, index) => {
      const from = joints[index];
      const count = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y));
      return Array.from({ length: count + 1 }, (_unused, step) => {
        const share = count === 0 ? 0 : step / count;
        return {
          x: from.x + (to.x - from.x) * share,
          y: from.y + (to.y - from.y) * share,
        };
      });
    });
  });
}

/** Reads the markers, the rows and the people out of a drawn frame. */
export function readCoordinationFrame(markup: string): CoordinationFrame {
  const ink = getPaintedInkFromMarkup(markup);
  return {
    ink,
    markers: [
      ...markup.matchAll(
        /<g data-team="([^"]*)"[^>]*data-x="([^"]*)" data-y="([^"]*)"/g,
      ),
    ].map(([, id, x, y]) => {
      const lines = ink.filter(({ data }) => {
        return data["data-team"] === id;
      });
      const box = getUnion(lines);
      assert.ok(box, `marker ${id} is painted`);
      return { id, x: Number(x), y: Number(y), box, lines };
    }),
    rows: [
      ...markup.matchAll(/<g data-team-legend="([^"]*)"([^>]*)>(.*?)<\/g>/g),
    ].map(([row, id, attributes]) => {
      const place = attributes.match(/data-assignment-place="([^"]*)"/)?.[1];
      return { id, place, markup: row };
    }),
    people: [
      ...markup.matchAll(
        /<g transform="translate\(([-\d.]+) ([-\d.]+)\) scale\(/g,
      ),
    ].map(([, x, y]) => {
      return { x: Number(x), y: Number(y) };
    }),
    teamHand: _readCircle({ markup, name: "data-team-hand" }),
    communityHand: _readCircle({ markup, name: "data-community-hand" }),
  };
}
