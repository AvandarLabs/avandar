import { prop, propEq } from "@avandar/utils";
import { SvgFrames } from "../../../../../tests/helpers/SvgPaintAssertions/SvgFrames";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { CoordinateFrameRegistration } from "../CoordinateFrameRegistration";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../CoordinateFrameRegistration.fixtures";
import { inputSchema, type Input } from "../CoordinateFrameRegistration.schema";

/** Draws the preset under every theme its tests use. */
export const registrationStage = makeCardStage<Input>({
  presetId: "coordinate-frame-registration",
  Preset: CoordinateFrameRegistration,
  inputSchema,
  typeSteps: ["3xs", "xs", "md"],
});

type Place = readonly [x: number, y: number];

/** The default input with its landmarks somewhere else. */
export function makeInputFromPlaces({
  places,
  ...changes
}: Readonly<
  Partial<Omit<Input, "landmarks">> & { places: readonly Place[] }
>): Input {
  return {
    ...DEFAULT_INPUT,
    ...changes,
    landmarks: places.map(([x, y], index) => {
      return { id: `p${index}`, label: `Place ${index + 1}`, x, y };
    }),
  };
}

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

const SAME = { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 };

/** Inputs by the story each one tells. */
export const REGISTRATION_INPUTS = {
  default: DEFAULT_INPUT,
  minimum: _getFixture("minimum"),
  dense: _getFixture("dense"),
  changed: _getFixture("changed"),
  corners: makeInputFromPlaces({
    places: [
      [0, 0],
      [100, 100],
    ],
    transform: SAME,
  }),
  mostlyOutside: makeInputFromPlaces({
    places: [
      [10, 20],
      [60, 45],
      [85, 80],
    ],
    transform: { scaleX: 0.25, scaleY: 0.25, offsetX: 50, offsetY: 50 },
  }),
  /** The longest numbers that an edge can have: a sign and two decimals. */
  longEdges: makeInputFromPlaces({
    places: [
      [70, 70],
      [95, 90],
    ],
    transform: { scaleX: 0.75, scaleY: 0.8, offsetX: -48.88, offsetY: -49.55 },
  }),
  stretched: makeInputFromPlaces({
    places: [
      [10, 20],
      [35, 45],
      [20, 80],
    ],
    transform: { scaleX: 2, scaleY: 0.5, offsetX: 0, offsetY: 0 },
  }),
  negativeOffsets: makeInputFromPlaces({
    places: [
      [30, 40],
      [60, 90],
      [75, 55],
    ],
    transform: { scaleX: 2, scaleY: 1.25, offsetX: -50, offsetY: -25 },
  }),
  fourWithoutPairs: makeInputFromPlaces({
    places: [
      [10, 15],
      [70, 20],
      [25, 65],
      [60, 80],
    ],
    showCoordinatePairs: false,
  }),
  /** Neighbors that would cover each other's numbers in both grids. */
  closeTogether: makeInputFromPlaces({
    places: [
      [40, 40],
      [44, 42],
      [41, 47],
      [80, 80],
    ],
    transform: { scaleX: 0.5, scaleY: 0.5, offsetX: 10, offsetY: 10 },
  }),
  /** Two on one spot in a corner, and two right beside them. */
  crowdedCorner: makeInputFromPlaces({
    places: [
      [100, 0],
      [100, 0],
      [97, 3],
      [95, 0],
    ],
    transform: SAME,
  }),
  allOnOneSpot: makeInputFromPlaces({
    places: [
      [50, 50],
      [50, 50],
      [50, 50],
      [50, 50],
    ],
  }),
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at every one of them. */
export const REGISTRATION_INPUT_NAMES = Object.keys(
  REGISTRATION_INPUTS,
) as Array<keyof typeof REGISTRATION_INPUTS>;

/** The frames of the two grids. */
export const GRID_BOXES = {
  source: { left: 65, top: 185, right: 305, bottom: 425 },
  target: { left: 555, top: 185, right: 795, bottom: 425 },
} as const satisfies Record<string, Box>;

/** The empty space between the grids. */
export const GAP: Box = { left: 306, top: 185, right: 554, bottom: 425 };

/** Canvas units of one schematic unit. */
export const UNIT = 2.4;

/** Where the landmarks are in either grid, by the transform itself. */
export function getPoints({
  input: { landmarks, transform },
  grid,
}: Readonly<{ input: Input; grid: keyof typeof GRID_BOXES }>): Array<{
  x: number;
  y: number;
}> {
  const { left, top } = GRID_BOXES[grid];
  return landmarks.map(({ x, y }) => {
    const isSource = grid === "source";
    const ownX = isSource ? x : x * transform.scaleX + transform.offsetX;
    const ownY = isSource ? y : y * transform.scaleY + transform.offsetY;
    return { x: left + ownX * UNIT, y: top + ownY * UNIT };
  });
}

/** The frames on which the landmarks are found in the second grid. */
export function getContacts({ landmarks }: Readonly<Input>): number[] {
  return landmarks.map((_landmark, index) => {
    return 80 + Math.round((24 * index) / (landmarks.length - 1));
  });
}

/** The largest side of a mark, which tells one from lines and frames. */
const LARGEST_MARK = 30;
/** The least width and height of a mark, which no upright line has. */
const LEAST_MARK = 4;

/** The painted marks whose middles lie in a box: no lines and no frames. */
export function getMarkInks({
  markup,
  box,
}: Readonly<{ markup: string; box: Box }>): Ink[] {
  return getPaintedInkFromMarkup(markup).filter((ink) => {
    const [width, height] = [ink.right - ink.left, ink.bottom - ink.top];
    const [x, y] = [(ink.left + ink.right) / 2, (ink.top + ink.bottom) / 2];
    return (
      Math.max(width, height) <= LARGEST_MARK &&
      Math.min(width, height) >= LEAST_MARK &&
      x >= box.left &&
      x <= box.right &&
      y >= box.top &&
      y <= box.bottom
    );
  });
}

/** The painted ink of a frame inside a tag with one of these names. */
export function getInks({
  markup,
  name,
}: Readonly<{ markup: string; name: string }>): Ink[] {
  return getPaintedInkFromMarkup(markup).filter(({ data }) => {
    return data[name] !== undefined;
  });
}

/** The whole painted box of every mark in a grid, outline included. */
export function getMarkBoxes({
  markup,
  grid,
}: Readonly<{ markup: string; grid: keyof typeof GRID_BOXES }>): Box[] {
  const name = `data-${grid}-mark`;
  const inks = getInks({ markup, name });
  const places = [
    ...new Set(
      inks.map(({ data }) => {
        return data[name];
      }),
    ),
  ];
  return places.map((place) => {
    const own = inks.filter(({ data }) => {
      return data[name] === place;
    });
    return {
      left: Math.min(...own.map(prop("left"))),
      top: Math.min(...own.map(prop("top"))),
      right: Math.max(...own.map(prop("right"))),
      bottom: Math.max(...own.map(prop("bottom"))),
    };
  });
}

/** One line of the second grid over the first one. */
export type OverlayLine = {
  axis: "x" | "y";
  /** In units of the second grid. */
  value: number;
  /** Its place in the numbers of the first grid. */
  at: number;
  opacity: number;
};

/** The lines of the second grid over the first one, as painted. */
export function getOverlayLines(markup: string): OverlayLine[] {
  const { source } = GRID_BOXES;
  return getInks({ markup, name: "data-overlay-line" }).flatMap((ink) => {
    const [axis, value] = ink.data["data-overlay-line"].split(":");
    const isAcross = axis === "x";
    const middle = isAcross
      ? (ink.left + ink.right) / 2 - source.left
      : (ink.top + ink.bottom) / 2 - source.top;
    return [
      {
        axis: isAcross ? "x" : "y",
        value: Number(value),
        at: middle / UNIT,
        opacity: ink.opacity,
      } as const,
    ];
  });
}

/** A text of a frame with its slot data, place and opacity. */
export type TaggedText = {
  tag: string;
  label: string;
  x: number;
  y: number;
};

/** The texts inside the groups that carry a name, with the name's value. */
export function getTaggedTexts({
  markup,
  name,
}: Readonly<{ markup: string; name: string }>): TaggedText[] {
  return [
    ...markup.matchAll(
      new RegExp(
        `<g[^>]* ${name}="([^"]*)"[^>]*>(?:(?!</g>).)*?(<text[^>]*>)(.*?)</text>`,
        "g",
      ),
    ),
  ].map(([, tag, text, content]) => {
    const attributes = SvgFrames.getSvgAttributes(text);
    const [, tspanX = "0"] = content.match(/<tspan[^>]* x="([^"]*)"/) ?? [];
    const [, tspanY = "0"] = content.match(/<tspan[^>]* y="([^"]*)"/) ?? [];
    return {
      tag,
      label: content.replace(/<[^>]*>/g, ""),
      x: Number(attributes.x ?? tspanX),
      y: Number(attributes.y ?? tspanY),
    };
  });
}

/** The IDs of the landmarks of an input, in order. */
export function getIds({ landmarks }: Readonly<Input>): string[] {
  return landmarks.map(prop("id"));
}

/** Classic and the themes with the slowest, quickest and wildest motion. */
export const FEW_THEMES = [
  "classic",
  "avandar",
  "slowest-everything",
  "fast-tempo",
  "zero-tempo-and-stagger",
  "reversing-travel",
  "overshooting-travel",
  "anticipating-travel",
];

/** The places of the marks of a grid as text, each one once. */
export function getPointNames(
  options: Readonly<{ input: Input; grid: keyof typeof GRID_BOXES }>,
): string[] {
  return [
    ...new Set(
      getPoints(options).map(({ x, y }) => {
        return `${x.toFixed(2)},${y.toFixed(2)}`;
      }),
    ),
  ];
}

/** A frame without the numbers on marks and plates, which are tested below. */
export function getWithoutKeys(markup: string): string {
  return markup.replace(/<g data-key-fill="[^"]*"[^>]*>.*?<\/g>/g, "");
}

/** Numbers from 0 to 1 that are the same on every run. */
export function makeSeries(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

/** Two to four landmarks close together, often at an edge or in a corner. */
export function makeCrowds(count: number): Input[] {
  const getShare = makeSeries(53);
  const getMiddle = (): number => {
    return [0, 100, getShare() * 100][Math.floor(getShare() * 3)];
  };
  return Array.from({ length: count }, () => {
    const spread = [4, 10, 25][Math.floor(getShare() * 3)];
    const [x, y] = [getMiddle(), getMiddle()];
    const getNear = (middle: number): number => {
      const value = middle + (getShare() - 0.5) * spread;
      return Math.round(Math.min(100, Math.max(0, value)) * 2) / 2;
    };
    return makeInputFromPlaces({
      places: Array.from({ length: 2 + Math.floor(getShare() * 3) }, () => {
        return [getNear(x), getNear(y)] as const;
      }),
      transform: SAME,
    });
  });
}
