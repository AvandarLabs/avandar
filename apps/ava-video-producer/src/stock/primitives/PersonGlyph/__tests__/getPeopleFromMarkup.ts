type Point = { x: number; y: number };

/** Where a group puts its own origin on the stage, and at what scale. */
type Place = Point & { scaleX: number; scaleY: number };

/** One painted `PersonGlyph` and the arms on it, in the glyph's own units. */
export type PaintedPerson = {
  /** The shoulder. A person who is drawn mirrored has a negative `scaleX`. */
  place: Place;
  /** Where the legs start. Undefined until the body has been read. */
  hip: Point | undefined;
  /** Arms that the glyph draws, from the shoulder to the hand. */
  ownArms: Point[][];
  /** Arms that the scene paints over the glyph, from the shoulder. */
  addedArms: Point[][];
};

type Reading = { places: Place[]; people: PaintedPerson[] };

type Tag = { name: string; attributes: string; place: Place };

const TAG = /<(\/?)(\w+)([^>]*?)(\/?)>/g;
const STAGE: Place = { x: 0, y: 0, scaleX: 1, scaleY: 1 };
/** The head, which nothing but a person glyph has at this place. */
const HEAD = /\scx="0" cy="-14" r="7"/;
/**
 * How far down the body an arm may start, in glyph units. An arm leaves the
 * body at the shoulder or just under it. A line that goes on from one of the
 * glyph's hands starts beside the body, and so does whatever is carried past.
 */
const SHOULDER_DEPTH = 3;
/** Rounding of a place on the stage that two groups arrive at. */
const ROUNDING = 1e-6;
/** Where the glyph draws its head. */
const HEAD_CIRCLE = { center: { x: 0, y: -14 }, radius: 7 };
/** Where the neck starts, at the shoulder's own height. */
const SHOULDER: Point = { x: 0, y: 0 };
/**
 * How far from the body, or from another arm, a viewer sees an arm as one of
 * its own, in glyph units. The lines of a body and of a heavy arm are together
 * nearly this wide, so anything closer runs into one thick line.
 */
const CLEARANCE = 4;
/** How far apart the points are that an arm is looked at, in glyph units. */
const SAMPLE_STEP = 0.25;

function _getNumbers(text: string): number[] {
  return [...text.matchAll(/-?\d*\.?\d+(?:e[-+]?\d+)?/g)].map(Number);
}

function _getAttribute({
  attributes,
  name,
}: Readonly<{ attributes: string; name: string }>): string {
  return attributes.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? "";
}

/** Where a group is, inside another one. No person or arm is rotated. */
function _getInnerPlace({
  place,
  transform,
}: Readonly<{ place: Place; transform: string }>): Place {
  return [...transform.matchAll(/(translate|scale)\(([^)]*)\)/g)].reduce(
    (outer, [, kind, list]) => {
      const [first, second] = _getNumbers(list);
      return kind === "translate"
        ? {
            ...outer,
            x: outer.x + first * outer.scaleX,
            y: outer.y + (second ?? 0) * outer.scaleY,
          }
        : {
            ...outer,
            scaleX: outer.scaleX * first,
            scaleY: outer.scaleY * (second ?? first),
          };
    },
    place,
  );
}

/** The corners of a path's straight strokes, stroke by stroke. */
function _getStrokesFromPath(path: string): Point[][] {
  return path.split(/(?=M)/).map((stroke) => {
    return [...stroke.matchAll(/([A-Za-z])([^A-Za-z]*)/g)].reduce<Point[]>(
      (points, [, command, list]) => {
        const [first, second] = _getNumbers(list);
        const { x, y } = points.at(-1) ?? { x: 0, y: 0 };
        const corner =
          command === "H"
            ? { x: first, y }
            : command === "V"
              ? { x, y: first }
              : { x: first, y: second };
        return [...points, corner];
      },
      [],
    );
  });
}

/** The strokes of a line or a path, where they are on the stage. */
function _getStrokesFromTag({ name, attributes, place }: Tag): Point[][] {
  const [x1, y1, x2, y2] = ["x1", "y1", "x2", "y2"].map((end) => {
    return Number(_getAttribute({ attributes, name: end }));
  });
  const strokes =
    name === "path"
      ? _getStrokesFromPath(_getAttribute({ attributes, name: "d" }))
      : name === "line"
        ? [
            [
              { x: x1, y: y1 },
              { x: x2, y: y2 },
            ],
          ]
        : [];
  return strokes.map((stroke) => {
    return stroke.map(({ x, y }) => {
      return {
        x: place.x + x * place.scaleX,
        y: place.y + y * place.scaleY,
      };
    });
  });
}

/** The hip and the arms that the glyph's own path draws. */
function _getOwnBody(
  attributes: string,
): Pick<PaintedPerson, "hip" | "ownArms"> {
  const strokes = _getStrokesFromPath(_getAttribute({ attributes, name: "d" }));
  const ownArms = strokes.flatMap((stroke) => {
    return stroke.slice(1).flatMap((corner, index) => {
      const ends = [corner, stroke[index]];
      const shoulderIndex = ends.findIndex(({ x, y }) => {
        return x === 0 && y === 0;
      });
      return shoulderIndex < 0 ? [] : [[SHOULDER, ends[1 - shoulderIndex]]];
    });
  });
  return { hip: strokes[0][1], ownArms };
}

/** Whether a stroke starts at a person's shoulder, in their own units. */
function _isFromShoulder([start]: readonly Point[]): boolean {
  return (
    Math.abs(start.x) <= ROUNDING &&
    start.y >= -ROUNDING &&
    start.y <= SHOULDER_DEPTH
  );
}

function _getDistance({
  point,
  line: [from, to],
}: Readonly<{ point: Point; line: readonly Point[] }>): number {
  const along = { x: to.x - from.x, y: to.y - from.y };
  const length = along.x ** 2 + along.y ** 2;
  const share =
    length === 0
      ? 0
      : ((point.x - from.x) * along.x + (point.y - from.y) * along.y) / length;
  const nearest = Math.min(1, Math.max(0, share));
  return Math.hypot(
    point.x - from.x - nearest * along.x,
    point.y - from.y - nearest * along.y,
  );
}

/** Points close together on an arm, from the shoulder to the hand. */
function _getPointsOnArm(arm: readonly Point[]): Point[] {
  return arm.slice(1).flatMap((to, index) => {
    const from = arm[index];
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const steps = Math.max(1, Math.ceil(length / SAMPLE_STEP));
    return Array.from({ length: steps + 1 }, (_, step) => {
      const share = step / steps;
      return {
        x: from.x + share * (to.x - from.x),
        y: from.y + share * (to.y - from.y),
      };
    });
  });
}

/** How far a point is outside the torso and the head. */
function _getBodyClearance({
  point,
  hip,
}: Readonly<{ point: Point; hip: Point }>): number {
  const { center, radius } = HEAD_CIRCLE;
  return Math.min(
    _getDistance({ point, line: [SHOULDER, hip] }),
    Math.hypot(point.x - center.x, point.y - center.y) - radius,
  );
}

/** Whether an arm leaves the body before it is lower than the hip. */
function _isClearOfBody({
  arm,
  hip,
}: Readonly<{ arm: readonly Point[]; hip: Point }>): boolean {
  return _getPointsOnArm(arm).some((point) => {
    return point.y <= hip.y && _getBodyClearance({ point, hip }) >= CLEARANCE;
  });
}

/** Whether the end of one arm lies on another arm. */
function _isCovered({
  arm,
  by,
}: Readonly<{ arm: readonly Point[]; by: readonly Point[] }>): boolean {
  const hand = arm.at(-1)!;
  return by.slice(1).some((to, index) => {
    return _getDistance({ point: hand, line: [by[index], to] }) < CLEARANCE;
  });
}

/**
 * The arms a viewer can make out on a person. An arm that runs along the torso
 * or stays on the head does not read as an arm, however long it is below the
 * hip. Tests use it to hold a scene to two arms for everybody.
 */
export function getArmCounts({
  hip,
  ownArms,
  addedArms,
}: Readonly<PaintedPerson>): {
  /** Arms that come clear of the body. */
  clear: number;
  /** The same, with arms that lie on each other counted as one. */
  apart: number;
} {
  const clear = [...ownArms, ...addedArms].filter((arm) => {
    return hip && _isClearOfBody({ arm, hip });
  });
  const apart = clear.reduce<Point[][]>((seen, arm) => {
    const isOnAnother = seen.some((other) => {
      return (
        _isCovered({ arm, by: other }) || _isCovered({ arm: other, by: arm })
      );
    });
    return isOnAnother ? seen : [...seen, arm];
  }, []);
  return { clear: clear.length, apart: apart.length };
}

/** Adds what one drawn element says about the people painted before it. */
function _getPeopleWithTag({
  people,
  tag,
}: Readonly<{ people: PaintedPerson[]; tag: Tag }>): PaintedPerson[] {
  const { name, attributes, place } = tag;
  if (name === "circle" && HEAD.test(attributes)) {
    return [...people, { place, hip: undefined, ownArms: [], addedArms: [] }];
  }
  const last = people.at(-1);
  if (last && !last.hip) {
    return [...people.slice(0, -1), { ...last, ..._getOwnBody(attributes) }];
  }
  const strokes = _getStrokesFromTag(tag);
  return people.map((person) => {
    const { x: shoulderX, y: shoulderY, scaleX, scaleY } = person.place;
    const added = strokes
      .map((stroke) => {
        return stroke.map(({ x, y }) => {
          return { x: (x - shoulderX) / scaleX, y: (y - shoulderY) / scaleY };
        });
      })
      .filter(_isFromShoulder);
    return { ...person, addedArms: [...person.addedArms, ...added] };
  });
}

/**
 * Every person in a drawn frame with the arms painted on them, in paint
 * order, whether an arm belongs to `PersonGlyph` or to the scene around it.
 * `getArmCounts` then says what a viewer counts. Draw the frame under a theme
 * with smooth lines, where a line starts exactly where it is put.
 */
export function getPeopleFromMarkup(markup: string): PaintedPerson[] {
  return [...markup.matchAll(TAG)].reduce<Reading>(
    ({ places, people }, [, isEnd, name, attributes, isEmpty]) => {
      if (isEnd) {
        return { places: places.slice(0, -1), people };
      }
      const transform = _getAttribute({ attributes, name: "transform" });
      const place = _getInnerPlace({ place: places.at(-1)!, transform });
      return {
        places: isEmpty ? places : [...places, place],
        people: _getPeopleWithTag({ people, tag: { name, attributes, place } }),
      };
    },
    { places: [STAGE], people: [] },
  ).people;
}
