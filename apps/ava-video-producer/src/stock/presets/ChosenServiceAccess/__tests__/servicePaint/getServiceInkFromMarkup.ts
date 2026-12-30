type Point = { x: number; y: number };

/** The attributes of one drawn element, as written. */
type Attributes = Record<string, string>;

type Frame = {
  x: number;
  y: number;
  scale: number;
  style: Attributes;
  opacity: number;
  /** The `data-` attributes of the element and of every group around it. */
  marks: Attributes;
};

/** One painted shape of a frame, in stage units. */
export type ServiceInk = {
  marks: Attributes;
  /** The shape's edges, as lines of straight steps. */
  lines: Point[][];
  /** Half the width of the stroke that is painted along the edges. */
  reach: number;
  stroke: string | undefined;
  fill: string | undefined;
  strokeOpacity: number;
  fillOpacity: number;
  /** How the shape is written, to name it in a failure. */
  source: string;
};

const TAG = /<(\/?)(g|svg|path|circle|rect|line)\b([^>]*?)(\/?)>/g;
const PAINT = [
  "stroke",
  "stroke-width",
  "fill",
  "fill-opacity",
  "stroke-opacity",
];
/** Corners of the shape that stands for a circle. */
const NUM_CIRCLE_CORNERS = 48;

function _getAttributes(text: string): Attributes {
  return Object.fromEntries(
    [...text.matchAll(/\s([\w:-]+)="([^"]*)"/g)].map(([, name, value]) => {
      return [name, value];
    }),
  );
}

function _getNumbers(text: string): number[] {
  return [...text.matchAll(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi)].map(Number);
}

/** The corners of a path. A curve is as wide as its control points. */
function _getLinesFromPath(path: string): Point[][] {
  const lines: Point[][] = [];
  let current: Point = { x: 0, y: 0 };
  [...path.matchAll(/([A-Za-z])([^A-Za-z]*)/g)].forEach(([, command, list]) => {
    const numbers = _getNumbers(list);
    const base = command === command.toLowerCase() ? current : { x: 0, y: 0 };
    const axis = command.toUpperCase();
    if (axis === "Z") {
      const line = lines[lines.length - 1];
      line.push(line[0]);
      current = line[0];
      return;
    }
    const corners =
      axis === "H"
        ? [{ x: base.x + numbers[0], y: current.y }]
        : axis === "V"
          ? [{ x: current.x, y: base.y + numbers[0] }]
          : numbers.flatMap((x, index) => {
              return index % 2 === 0
                ? [{ x: base.x + x, y: base.y + numbers[index + 1] }]
                : [];
            });
    if (axis === "M") {
      lines.push(corners);
    } else {
      lines[lines.length - 1].push(...corners);
    }
    current = corners[corners.length - 1];
  });
  return lines;
}

function _getLinesFromElement({
  name,
  attributes,
}: Readonly<{ name: string; attributes: Attributes }>): Point[][] {
  const read = (key: string): number => {
    return Number(attributes[key] ?? 0);
  };
  if (name === "path") {
    return _getLinesFromPath(attributes.d);
  }
  if (name === "line") {
    return [
      [
        { x: read("x1"), y: read("y1") },
        { x: read("x2"), y: read("y2") },
      ],
    ];
  }
  if (name === "circle") {
    return [
      Array.from({ length: NUM_CIRCLE_CORNERS + 1 }, (_, corner) => {
        const angle = (corner * 2 * Math.PI) / NUM_CIRCLE_CORNERS;
        return {
          x: read("cx") + read("r") * Math.cos(angle),
          y: read("cy") + read("r") * Math.sin(angle),
        };
      }),
    ];
  }
  const [left, top] = [read("x"), read("y")];
  const [right, bottom] = [left + read("width"), top + read("height")];
  return [
    [
      { x: left, y: top },
      { x: right, y: top },
      { x: right, y: bottom },
      { x: left, y: bottom },
      { x: left, y: top },
    ],
  ];
}

function _getInnerFrame({
  outer,
  attributes,
}: Readonly<{ outer: Frame; attributes: Attributes }>): Frame {
  const moved = [
    ...(attributes.transform ?? "").matchAll(/(translate|scale)\(([^)]*)\)/g),
  ].reduce(
    (place, [, kind, list]) => {
      const [first, second = 0] = _getNumbers(list);
      return kind === "scale"
        ? { ...place, scale: place.scale * first }
        : {
            ...place,
            x: place.x + first * place.scale,
            y: place.y + second * place.scale,
          };
    },
    { x: outer.x, y: outer.y, scale: outer.scale },
  );
  const entries = Object.entries(attributes);
  return {
    ...moved,
    opacity: outer.opacity * Number(attributes.opacity ?? 1),
    style: {
      ...outer.style,
      ...Object.fromEntries(
        entries.filter(([name]) => {
          return PAINT.includes(name);
        }),
      ),
    },
    marks: {
      ...outer.marks,
      ...Object.fromEntries(
        entries.filter(([name]) => {
          return name.startsWith("data-");
        }),
      ),
    },
  };
}

function _getPaint(value: string | undefined): string | undefined {
  return value === "none" ? undefined : value;
}

function _getInk({
  frame,
  name,
  attributes,
}: Readonly<{
  frame: Frame;
  name: string;
  attributes: Attributes;
}>): ServiceInk {
  const { style, scale, opacity, marks } = frame;
  const stroke = _getPaint(style.stroke);
  return {
    marks,
    stroke,
    fill: _getPaint(style.fill ?? "#000000"),
    reach: stroke ? (Number(style["stroke-width"] ?? 1) * scale) / 2 : 0,
    strokeOpacity: opacity * Number(style["stroke-opacity"] ?? 1),
    fillOpacity: opacity * Number(style["fill-opacity"] ?? 1),
    lines: _getLinesFromElement({ name, attributes }).map((line) => {
      return line.map(({ x, y }) => {
        return { x: frame.x + x * scale, y: frame.y + y * scale };
      });
    }),
    source: `${name} ${JSON.stringify(attributes)}`,
  };
}

/**
 * Every shape a frame of the access scene paints, in paint order, with the
 * stroke, the opacity and the marks it has from the groups around it. Tests
 * measure clearance and contrast on it, so that they read the picture and not
 * the numbers it was made from. Words are left out.
 */
export function getServiceInkFromMarkup(markup: string): ServiceInk[] {
  const frames: Frame[] = [
    { x: 0, y: 0, scale: 1, style: {}, opacity: 1, marks: {} },
  ];
  const ink: ServiceInk[] = [];
  [...markup.matchAll(TAG)].forEach(([, isEnd, name, text, isEmpty]) => {
    if (isEnd) {
      if (name === "g" || name === "svg") {
        frames.pop();
      }
      return;
    }
    const attributes = _getAttributes(text);
    const frame = _getInnerFrame({
      outer: frames[frames.length - 1],
      attributes,
    });
    if (name === "g" || name === "svg") {
      if (!isEmpty) {
        frames.push(frame);
      }
      return;
    }
    const drawn = _getInk({ frame, name, attributes });
    if (drawn.stroke || drawn.fill) {
      ink.push(drawn);
    }
  });
  return ink;
}
