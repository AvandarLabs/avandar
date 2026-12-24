type Point = { x: number; y: number };

/** Where a group puts its own origin on the stage, and at what size. */
type Place = Point & { scaleX: number; scaleY: number };

/** One painted `PersonGlyph` and the arms a viewer sees on it. */
export type PaintedPerson = {
  shoulder: Point;
  /** Stage units for one of the glyph's own. */
  scale: number;
  /** Undefined until the glyph's body has been read. */
  ownArms: number | undefined;
  /** Arms that the scene paints over the glyph, from the shoulder. */
  addedArms: number;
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

/** How many of the glyph's own strokes end at its shoulder. */
function _getNumOwnArms(attributes: string): number {
  const strokes = _getStrokesFromPath(_getAttribute({ attributes, name: "d" }));
  return strokes.flatMap((stroke) => {
    return stroke.slice(1).filter((corner, index) => {
      return [corner, stroke[index]].some(({ x, y }) => {
        return x === 0 && y === 0;
      });
    });
  }).length;
}

/** Whether a stroke starts at a person's shoulder and leaves their body. */
function _isArmOf({
  person: { shoulder, scale },
  stroke,
}: Readonly<{ person: PaintedPerson; stroke: Point[] }>): boolean {
  const [start] = stroke;
  const depth = (start.y - shoulder.y) / scale;
  const isOnTheBody = ({ x }: Point) => {
    return Math.abs(x - shoulder.x) <= ROUNDING;
  };
  return (
    isOnTheBody(start) &&
    depth >= -ROUNDING &&
    depth <= SHOULDER_DEPTH &&
    // An arm that hangs straight down is hidden by the body it hangs on.
    !stroke.every(isOnTheBody)
  );
}

/** Adds what one drawn element says about the people painted before it. */
function _getPeopleWithTag({
  people,
  tag,
}: Readonly<{ people: PaintedPerson[]; tag: Tag }>): PaintedPerson[] {
  const { name, attributes, place } = tag;
  if (name === "circle" && HEAD.test(attributes)) {
    const { x, y, scaleY } = place;
    const person = { shoulder: { x, y }, scale: scaleY, addedArms: 0 };
    return [...people, { ...person, ownArms: undefined }];
  }
  const last = people.at(-1);
  if (last && last.ownArms === undefined) {
    const ownArms = _getNumOwnArms(attributes);
    return [...people.slice(0, -1), { ...last, ownArms }];
  }
  const strokes = _getStrokesFromTag(tag);
  return people.map((person) => {
    const added = strokes.filter((stroke) => {
      return _isArmOf({ person, stroke });
    });
    return { ...person, addedArms: person.addedArms + added.length };
  });
}

/**
 * Every person in a drawn frame with the arms painted on them, in paint
 * order. Tests use it to compare what a viewer counts on a person, whether an
 * arm belongs to `PersonGlyph` or to the scene around it. Draw the frame under
 * a theme with smooth lines, where a line starts exactly where it is put.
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
