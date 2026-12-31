import assert from "node:assert/strict";
import { propEq } from "@avandar/utils";
import {
  getPaintedInkFromMarkup,
  getUnion,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getSegmentsFromPath } from "../../PrivateCaseConversation/__tests__/getSegmentsFromPath";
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
  const place = input.places.find(propEq("id", placeId));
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

/** Finds a point on a line or a curve from its ends and control points. */
function _getPointOnSegment({
  points,
  share,
}: Readonly<{ points: readonly Point[]; share: number }>): Point {
  const [only, ...rest] = points;
  if (rest.length === 0) {
    return only;
  }
  return _getPointOnSegment({
    share,
    points: rest.map((to, index) => {
      const from = points[index];
      return {
        x: from.x + (to.x - from.x) * share,
        y: from.y + (to.y - from.y) * share,
      };
    }),
  });
}

/** Small boxes close together along every line with a data attribute. */
export function getStretchesOnPaths({
  markup,
  name,
}: Readonly<Record<"markup" | "name", string>>): Box[] {
  return [
    ...markup.matchAll(new RegExp(`<path\\b[^>]*\\b${name}\\b[^>]*>`, "g")),
  ].flatMap(([tag]) => {
    const [d, width] = ["d", "stroke-width"].map((attribute) => {
      return tag.match(new RegExp(`\\s${attribute}="([^"]+)"`))?.[1];
    });
    assert.ok(d && width, `${name} is a line`);
    const half = Number(width) / 2;
    return getSegmentsFromPath(d).flatMap(({ points }) => {
      const end = points[points.length - 1];
      const count = Math.max(
        1,
        Math.ceil(Math.hypot(end.x - points[0].x, end.y - points[0].y)),
      );
      return Array.from({ length: count + 1 }, (_unused, step) => {
        const { x, y } = _getPointOnSegment({ points, share: step / count });
        return {
          left: x - half,
          right: x + half,
          top: y - half,
          bottom: y + half,
        };
      });
    });
  });
}

/** Reads one end of a rod with the radius it is painted at. */
function _readTip({
  markup,
  name,
}: Readonly<Record<"markup" | "name", string>>): Point & { radius: number } {
  const tag = markup.match(new RegExp(`<circle\\b[^>]*\\b${name}\\b[^>]*>`));
  assert.ok(tag, `${name} is painted`);
  const radius = Number(tag[0].match(/\sr="([^"]+)"/)?.[1]);
  return { ..._readCircle({ markup, name }), radius };
}

/**
 * Measures the room between the painted outline of a place and the nearest
 * paint of the handler's arm, rod, fist and hand. Below 0 they cross.
 */
export function getRoomToPlace({
  markup,
  place,
}: Readonly<{ markup: string; place: Input["places"][number] }>): number {
  const [x, y] = [340 + place.x * 270, 160 + place.y * 280];
  const start = markup.indexOf(`<g data-place="${place.id}">`);
  assert.ok(start >= 0, `place ${place.id} is painted`);
  const outline = Number(
    markup.slice(start).match(/\sstroke-width="([^"]+)"/)?.[1],
  );
  const lines = ["data-team-arm", "data-team-rod"].flatMap((name) => {
    return getStretchesOnPaths({ markup, name }).map((box) => {
      const middle = {
        x: (box.left + box.right) / 2,
        y: (box.top + box.bottom) / 2,
      };
      return (
        Math.hypot(middle.x - x, middle.y - y) - (box.right - box.left) / 2
      );
    });
  });
  const ends = ["data-team-fist", "data-team-hand"].map((name) => {
    const tip = _readTip({ markup, name });
    return Math.hypot(tip.x - x, tip.y - y) - tip.radius;
  });
  return Math.min(...lines, ...ends) - 25 - outline / 2;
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
