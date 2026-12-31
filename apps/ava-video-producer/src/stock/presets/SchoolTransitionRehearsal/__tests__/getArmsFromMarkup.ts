import { valNotEq } from "@avandar/utils";
import {
  getPeopleFromMarkup,
  type PaintedPerson,
} from "../../../primitives/PersonGlyph/__tests__/getPeopleFromMarkup";

type Point = { x: number; y: number };

/** The farthest two strokes are apart that a viewer sees as one line. */
const TOUCH = 4;
/** A whole group, a line or a path, wherever it stands in a drawing. */
const TAG = /<(\/?)(\w+)([^>]*?)(\/?)>/g;

/** The part of a drawing from a group's opening tag to its closing one. */
function _getGroup({
  markup,
  opening,
}: Readonly<{ markup: string; opening: string }>): string {
  const start = markup.indexOf(opening);
  const tags = [...markup.slice(start).matchAll(TAG)];
  const depths = tags.reduce<number[]>((counts, [, isEnd, , , isEmpty]) => {
    const step = isEnd ? -1 : isEmpty ? 0 : 1;
    return [...counts, (counts.at(-1) ?? 0) + step];
  }, []);
  const last = tags[depths.indexOf(0)];
  return markup.slice(start, start + last.index + last[0].length);
}

function _getNumber({
  tag,
  name,
}: Readonly<{ tag: string; name: string }>): number {
  return Number(tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1]);
}

/** Every stroke of a group outside its glyph, corner by corner. */
function _getStrokes(markup: string): Point[][] {
  return [...markup.matchAll(TAG)].flatMap(([tag, isEnd, name]) => {
    if (isEnd) {
      return [];
    }
    if (name === "line") {
      return [
        ["1", "2"].map((end) => {
          return {
            x: _getNumber({ tag, name: `x${end}` }),
            y: _getNumber({ tag, name: `y${end}` }),
          };
        }),
      ];
    }
    const path = name === "path" ? tag.match(/\sd="([^"]*)"/)?.[1] : undefined;
    return (path ?? "")
      .split(/(?=M)/)
      .filter(Boolean)
      .map((stroke) => {
        return [...stroke.matchAll(/[ML]\s*(-?[\d.]+)[ ,]+(-?[\d.]+)/g)].map(
          ([, x, y]) => {
            return { x: Number(x), y: Number(y) };
          },
        );
      });
  });
}

function _isTouching({
  one,
  other,
}: Readonly<{ one: Point; other: Point }>): boolean {
  return Math.hypot(one.x - other.x, one.y - other.y) <= TOUCH;
}

/** Puts every stroke that goes on where a line ends onto that line. */
function _joinStrokes({
  line,
  strokes,
}: Readonly<{ line: Point[]; strokes: readonly Point[][] }>): Point[] {
  const end = line.at(-1)!;
  const joined = strokes.find((stroke) => {
    return [stroke[0], stroke.at(-1)!].some((corner) => {
      return _isTouching({ one: corner, other: end });
    });
  });
  if (!joined) {
    return line;
  }
  const onward = _isTouching({ one: joined[0], other: end })
    ? joined
    : [...joined].reverse();
  return _joinStrokes({
    line: [...line, ...onward],
    strokes: strokes.filter(valNotEq(joined)),
  });
}

/**
 * One person with every arm a viewer sees on them, in the glyph's own units.
 * Lines that touch count as one arm from the shoulder to the last hand, so it
 * makes no difference in how many pieces an arm is painted. A stroke of the
 * person that hangs on no shoulder is returned as loose.
 */
export function getArmsFromMarkup({
  markup,
  who,
}: Readonly<{ markup: string; who: "learner" | "companion" }>): {
  person: PaintedPerson;
  numLoose: number;
} {
  const group = _getGroup({ markup, opening: `<g data-figure="${who}"` });
  const glyph = _getGroup({ markup: group, opening: '<g transform="' });
  const [{ place, ...person }] = getPeopleFromMarkup(glyph);
  const strokes = _getStrokes(group.replace(glyph, ""));
  const starts = strokes.filter(([start]) => {
    return _isTouching({ one: start, other: place });
  });
  const others = strokes.filter((stroke) => {
    return !starts.includes(stroke);
  });
  const arms = starts.map((start) => {
    return _joinStrokes({ line: start, strokes: others });
  });
  const numUsed = new Set(arms.flat()).size;
  return {
    person: {
      ...person,
      place,
      addedArms: arms.map((arm) => {
        return arm.map(({ x, y }) => {
          return {
            x: (x - place.x) / place.scaleX,
            y: (y - place.y) / place.scaleY,
          };
        });
      }),
    },
    numLoose: new Set(strokes.flat()).size - numUsed,
  };
}
