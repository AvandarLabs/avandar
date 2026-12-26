import { prop } from "@avandar/utils";
import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { ClusterEpicurveLink } from "../ClusterEpicurveLink";
import {
  changedInput,
  defaultInput,
  fixtures,
} from "../ClusterEpicurveLink.fixtures";
import { inputSchema, type Input } from "../ClusterEpicurveLink.schema";
import type { Word } from "../../GroupedValuePicker/__tests__/listWordClashes";

const PARTS = {
  presetId: "cluster-epicurve-link",
  Preset: ClusterEpicurveLink,
  inputSchema,
} as const;

const cardStage = makeCardStage<Input>({ ...PARTS, typeSteps: ["3xs", "xl"] });
/** The themes that set the figures of the totals at the largest sizes. */
const FIGURE_EXTREMES = makeStockTextExtremes({ fontSizeSteps: ["28"] });
/** The least and the most a theme can take from what steps back. */
const DIMMED_EXTREMES = [0, 1].map((dimmed) => {
  return makeClassicTheme({
    name: `dimmed-${dimmed}`,
    semantic: { alpha: { dimmed }, color: { textMuted: "#ffffff" } },
  });
});
const ownStage = makePresetStage<Input>({
  ...PARTS,
  themes: [...FIGURE_EXTREMES, ...DIMMED_EXTREMES],
});
const [FIGURE_THEMES, DIMMED_THEMES] = [FIGURE_EXTREMES, DIMMED_EXTREMES].map(
  (themes) => {
    return themes.map(prop("name"));
  },
);
const OWN_THEMES = new Set([...FIGURE_THEMES, ...DIMMED_THEMES]);

/** Draws the preset under every theme its tests use. */
export const clusterStage = {
  ...cardStage,
  /** One theme for every way a theme can paint a settled frame. */
  paintThemes: [...cardStage.paintThemes, ...FIGURE_THEMES],
  /** The themes in which a mark could step back too far, or not at all. */
  dimmedThemes: DIMMED_THEMES,
  /** The markup of one frame. Classic and the default input if not named. */
  draw: ({
    input = defaultInput,
    ...shot
  }: Readonly<{
    frame: number;
    input?: Input;
    themeName?: string;
  }>): string => {
    return OWN_THEMES.has(shot.themeName ?? "classic")
      ? ownStage.draw({ ...shot, input })
      : cardStage.draw({ ...shot, input });
  },
};

/** The themes that come with the producer. */
export const BUILT_IN_THEMES = [
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
];

const DENSE = fixtures[2].input;
const LONG_DAYS = [
  "Mon 3 March 2025",
  "Tue 4 March 2025",
  "Wed 5 March 2025",
  "Thu 6 March 2025",
  "Fri 7 March 2025",
  "Sat 8 March 2025",
];
const WEEKDAYS = [
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
  "Monday",
];
const SPREAD_PLACES = [
  [10, 12],
  [48, 8],
  [86, 20],
  [22, 40],
  [60, 44],
  [92, 58],
  [14, 74],
  [50, 82],
  [80, 88],
  [36, 62],
];
/** Three in the group, then one beside its left edge and one above it. */
const NEAR_EDGE_PLACES = [
  [40, 30],
  [60, 60],
  [50, 45],
  [30.4, 45],
  [50, 21.6],
];

/** Ten cases in ten places over six days, eight of them investigated. */
const SPREAD: Input = {
  ...defaultInput,
  cases: SPREAD_PLACES.map(([x, y], index) => {
    return {
      id: `case-${index}`,
      label: `Case ${index + 1}`,
      x,
      y,
      onsetBinId: index % 7 === 6 ? null : `day-${index % 7}`,
    };
  }),
  timeBins: LONG_DAYS.map((label, index) => {
    return { id: `day-${index}`, label };
  }),
  investigationCaseIds: SPREAD_PLACES.slice(0, 8).map((_, index) => {
    return `case-${index}`;
  }),
  focusedBinId: "day-1",
};

/** Inputs by what each one shows. */
export const CLUSTER_INPUTS = {
  /** Two cases on one day, one of them outside the group. */
  default: defaultInput,
  /** A day with an empty ID, and one investigated case. */
  minimum: fixtures[1].input,
  /** Twelve cases on one day in one place, with the widest words. */
  dense: DENSE,
  /** Every onset is unknown, no day is chosen and no lines are drawn. */
  changed: changedInput,
  /** Twelve unknown onsets, eight of them investigated. */
  denseUnknown: {
    ...DENSE,
    cases: DENSE.cases.map((record, index) => {
      const [x, y] = SPREAD_PLACES[index % SPREAD_PLACES.length];
      return { ...record, x, y, onsetBinId: null };
    }),
    timeBins: SPREAD.timeBins,
    focusedBinId: null,
    showIdentityGuides: false,
  },
  spread: SPREAD,
  /** Three investigated cases of different days on one pin. */
  onePlace: {
    ...defaultInput,
    cases: defaultInput.cases.map((record) => {
      return { ...record, x: 100, y: 0 };
    }),
  },
  /** The chosen day has no cases. */
  emptyDay: {
    ...SPREAD,
    cases: SPREAD.cases.map((record) => {
      return {
        ...record,
        onsetBinId: record.onsetBinId === "day-1" ? "day-3" : record.onsetBinId,
      };
    }),
  },
  /** Names that need two rows, and pins low on the map beside them. */
  weekdays: {
    ...SPREAD,
    cases: SPREAD.cases.map((record) => {
      return { ...record, y: 100 - record.y / 2 };
    }),
    timeBins: WEEKDAYS.map((label, index) => {
      return { id: `day-${index}`, label };
    }),
  },
  /** Dates without a space, beside an unknown name of several words. */
  isoDates: {
    ...SPREAD,
    timeBins: SPREAD.timeBins.map((bin, index) => {
      return { ...bin, label: `2025-12-2${index + 4}` };
    }),
    copy: { ...SPREAD.copy, unknown: "Symptom onset not yet known" },
  },
  /** The bracket would run through two pins that it does not hold. */
  nearEdge: {
    ...defaultInput,
    cases: defaultInput.cases.map((record, index) => {
      const [x, y] = NEAR_EDGE_PLACES[index];
      return { ...record, x, y };
    }),
  },
  /** The widest capitals in every label, and names on three lines. */
  widest: {
    ...DENSE,
    cases: DENSE.cases.map((record, index) => {
      const { x, y, onsetBinId } = SPREAD.cases[index % SPREAD_PLACES.length];
      return { ...record, x, y, onsetBinId, label: "WWW WWWWWWWWWWWW WWW" };
    }),
    timeBins: SPREAD.timeBins.map((bin) => {
      return { ...bin, label: "WWWW WWWWWW WWWW" };
    }),
    focusedBinId: "day-1",
    copy: Object.fromEntries(
      Object.keys(DENSE.copy).map((field) => {
        return [field, "WWWWW WWWWWW WWWWWW WWWWWWW WWWWW WWWWWW WWW"];
      }),
    ) as Input["copy"],
  },
} satisfies Record<string, Input>;

/** The names of the inputs, for tests that look at all of them. */
export const CLUSTER_INPUT_NAMES = Object.keys(CLUSTER_INPUTS) as ReadonlyArray<
  keyof typeof CLUSTER_INPUTS
>;

/** A case's disc or block, by its place in the input, and its color. */
export type CaseMark = Box & { color: string; opacity: number };

function _getMarks({
  markup,
  input,
  attribute,
}: Readonly<{
  markup: string;
  input: Input;
  attribute: string;
}>): CaseMark[] {
  const ink = getPaintedInkFromMarkup(markup);
  return input.cases.map(({ id }) => {
    const own = ink.filter(({ data, left, right }) => {
      return data[attribute] === id && right - left > 6;
    });
    if (own.length !== 1) {
      throw new Error(`${own.length} marks for ${attribute} ${id}`);
    }
    return own[0];
  });
}

type Drawn = Readonly<{ markup: string; input: Input }>;

/** The disc of each case on the map. Throws unless there is one for each. */
export function getPins(drawn: Drawn): CaseMark[] {
  return _getMarks({ ...drawn, attribute: "data-map-case" });
}

/** The block of each case in the chart. Throws unless there is one for each. */
export function getUnits(drawn: Drawn): CaseMark[] {
  return _getMarks({ ...drawn, attribute: "data-histogram-case" });
}

/** Everything painted under one `data-*` attribute. */
export function getInkOf({
  markup,
  attribute,
}: Readonly<{ markup: string; attribute: string }>): Ink[] {
  return getPaintedInkFromMarkup(markup).filter(({ data }) => {
    return data[attribute] !== undefined;
  });
}

/** The words of a frame that say exactly this. */
export function getWords({
  markup,
  label,
}: Readonly<{ markup: string; label: string }>): Word[] {
  return getWordsFromMarkup(markup).filter((word) => {
    return word.label === label;
  });
}

/** The middle of a box. */
export function getMiddle({ left, top, right, bottom }: Box): {
  x: number;
  y: number;
} {
  return { x: (left + right) / 2, y: (top + bottom) / 2 };
}

/** One line from a pin to its block: its case and its corners. */
export type GuideLine = {
  id: string;
  points: Array<{ x: number; y: number }>;
};

/** The lines of a frame, in themes that draw them straight. */
export function getGuides(markup: string): GuideLine[] {
  return [
    ...markup.matchAll(/data-identity-guide="([^"]*)"[^]*?<path d="([^"]*)"/g),
  ].map(([, id, d]) => {
    const numbers = d.match(/-?[\d.]+/g)!.map(Number);
    return {
      id,
      points: numbers.flatMap((x, index) => {
        return index % 2 === 0 ? [{ x, y: numbers[index + 1] }] : [];
      }),
    };
  });
}

/** Points every unit along a line. */
export function getPointsAlong({
  points,
}: Readonly<Pick<GuideLine, "points">>): Array<{ x: number; y: number }> {
  return points.slice(1).flatMap((to, index) => {
    const from = points[index];
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const numSteps = Math.max(1, Math.ceil(length));
    return Array.from({ length: numSteps + 1 }, (_, step) => {
      const share = step / numSteps;
      return {
        x: from.x + (to.x - from.x) * share,
        y: from.y + (to.y - from.y) * share,
      };
    });
  });
}
