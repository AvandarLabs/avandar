import assert from "node:assert/strict";
import { propEq } from "@avandar/utils";
import {
  getWordsFromMarkup,
  type Word,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getPaintedInkFromMarkup,
  getUnion,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { calendarStage } from "./calendarStage";
import type { Input } from "../PersonLedSupportCalendar.schema";

/** A frame of the calendar under a theme, Classic by default. */
export type Shot = {
  input: Input;
  frame: number;
  themeName?: string;
};
type Person = "participant" | "worker";

/** What a test looks at in one frame. */
export type CalendarFrame = {
  markup: string;
  words: Word[];
  /** The visit's own card, without its tab. */
  visit: Box;
  /** What covers the calendar behind the visit. */
  face: Box;
  /** Whether that card has a fill and a whole line, as agreed ones have. */
  isSolid: boolean;
  /** The cards of the commitments that stay. */
  taken: Box[];
  tab: Box;
  hands: Record<Person, { x: number; y: number }>;
  arms: Record<Person, Box[]>;
};

/** Every element of a kind with its attributes. */
function _getTags({
  markup,
  pattern,
}: Readonly<{ markup: string; pattern: RegExp }>): Array<
  Record<string, string>
> {
  return [...markup.matchAll(pattern)].map(([tag]) => {
    return Object.fromEntries(
      [...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, name, value]) => {
        return [name, value];
      }),
    );
  });
}

function _getBox(tag: Record<string, string>): Box {
  const [left, top] = [Number(tag.x), Number(tag.y)];
  return {
    left,
    top,
    right: left + Number(tag.width),
    bottom: top + Number(tag.height),
  };
}

function _getHand({
  markup,
  person,
}: Readonly<{ markup: string; person: Person }>): { x: number; y: number } {
  const [tag] = _getTags({
    markup,
    pattern: new RegExp(`<circle[^>]*data-${person}-hand[^>]*>`, "g"),
  });
  return { x: Number(tag.cx), y: Number(tag.cy) };
}

/** The visit's card, which there is one of, and the other commitments'. */
function _getBookings({
  markup,
  id,
}: Readonly<{ markup: string; id: string }>): {
  visit: Record<string, string>;
  taken: Box[];
} {
  const bookings = _getTags({
    markup,
    pattern: /<rect[^>]*data-booking="[^>]*>/g,
  });
  const visits = bookings.filter((tag) => {
    return tag["data-booking"] === id;
  });
  assert.equal(visits.length, 1, "one visit");
  return {
    visit: visits[0],
    taken: bookings
      .filter((tag) => {
        return tag["data-booking"] !== id;
      })
      .map(_getBox),
  };
}

/** Where both hands are, without reading anything else of the frame. */
export function readHands(shot: Readonly<Shot>): CalendarFrame["hands"] {
  const markup = calendarStage.draw(shot);
  return {
    participant: _getHand({ markup, person: "participant" }),
    worker: _getHand({ markup, person: "worker" }),
  };
}

/** Reads the painted calendar. Boxes are those of a theme with smooth lines. */
export function readCalendar(shot: Readonly<Shot>): CalendarFrame {
  const markup = calendarStage.draw(shot);
  const support = shot.input.commitments.find(propEq("kind", "support"))!;
  const { visit, taken } = _getBookings({ markup, id: support.id });
  const ink = getPaintedInkFromMarkup(markup);
  const getMarked = (name: string): Box[] => {
    return ink.filter(({ data }) => {
      return data[name] !== undefined;
    });
  };
  return {
    markup,
    words: getWordsFromMarkup(markup),
    visit: _getBox(visit),
    face: getUnion(
      ink.filter(({ data }) => {
        return data["data-card-face"] === support.id;
      }),
    )!,
    isSolid: visit.fill !== "none" && visit["stroke-dasharray"] === undefined,
    taken,
    tab: getUnion(getMarked("data-visit-tab"))!,
    hands: {
      participant: _getHand({ markup, person: "participant" }),
      worker: _getHand({ markup, person: "worker" }),
    },
    arms: {
      participant: getMarked("data-participant-arm"),
      worker: getMarked("data-worker-arm"),
    },
  };
}

/** Every quarter of a frame from one frame to another. */
export function listQuarters(from: number, to: number): number[] {
  return Array.from({ length: (to - from) * 4 + 1 }, (_, index) => {
    return from + index / 4;
  });
}

/** How far a point is from a box, 0 on it. */
export function getReach({
  point,
  box,
}: Readonly<{ point: { x: number; y: number }; box: Box }>): number {
  return Math.hypot(
    Math.max(box.left - point.x, 0, point.x - box.right),
    Math.max(box.top - point.y, 0, point.y - box.bottom),
  );
}
