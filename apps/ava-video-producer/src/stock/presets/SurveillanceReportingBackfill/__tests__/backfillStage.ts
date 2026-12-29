import { prop, propEq } from "@avandar/utils";
import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { makeCardStage } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  getUnion,
  isInside,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { SurveillanceReportingBackfill } from "../SurveillanceReportingBackfill";
import { DEFAULT_INPUT } from "../SurveillanceReportingBackfill.fixtures";
import {
  inputSchema,
  type Input,
} from "../SurveillanceReportingBackfill.schema";
import type { Word } from "../../GroupedValuePicker/__tests__/listWordClashes";

const PARTS = {
  presetId: "surveillance-reporting-backfill",
  Preset: SurveillanceReportingBackfill,
  inputSchema,
} as const;

const cardStage = makeCardStage<Input>({
  ...PARTS,
  typeSteps: ["3xs", "xs", "md"],
});
/** The largest totals, and marks that step back in white. */
const OWN_EXTREMES = [
  ...makeStockTextExtremes({ fontSizeSteps: ["28"] }),
  makeClassicTheme({
    name: "white-quiet-marks",
    semantic: {
      color: {
        inactive: "#ffffff",
        textMuted: "#ffffff",
        accentAlt: "#ffffff",
        highlight: "#ffffff",
      },
    },
  }),
];
const OWN_THEMES = OWN_EXTREMES.map(prop("name"));
const ownStage = makePresetStage<Input>({ ...PARTS, themes: OWN_EXTREMES });

/** Draws the preset under every theme its tests use. */
export const backfillStage = {
  ...cardStage,
  /** One theme for every way a theme can paint a settled frame. */
  paintThemes: [...cardStage.paintThemes, ...OWN_THEMES],
  /** The markup of one frame. Classic and the default input if not named. */
  draw: ({
    input = DEFAULT_INPUT,
    ...shot
  }: Readonly<{
    frame: number;
    input?: Input;
    themeName?: string;
  }>): string => {
    return OWN_THEMES.includes(shot.themeName ?? "classic")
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

/** Reads a frame once, however many questions a test asks about it. */
function _makeReader<Result>(
  read: (markup: string) => Result,
): (markup: string) => Result {
  const last: { markup?: string; result?: Result } = {};
  return (markup) => {
    if (last.markup !== markup) {
      Object.assign(last, { markup, result: read(markup) });
    }
    return last.result as Result;
  };
}

/** All paint of a frame. */
export const readInk = _makeReader(getPaintedInkFromMarkup);
/** All words of a frame, each with the box around its letters. */
export const readWords = _makeReader(getWordsFromMarkup);

/** Everything painted under one `data-*` attribute, or one value of it. */
export function getInkOf({
  markup,
  attribute,
  value,
}: Readonly<{ markup: string; attribute: string; value?: string }>): Ink[] {
  return readInk(markup).filter(({ data }) => {
    return value === undefined
      ? data[attribute] !== undefined
      : data[attribute] === value;
  });
}

/** The words of a frame that say exactly this. */
export function getWords({
  markup,
  label,
}: Readonly<{ markup: string; label: string }>): Word[] {
  return readWords(markup).filter(propEq("label", label));
}

/** A report's chip: the box around its paint, and the number on it. */
export type Chip = Box & { id: string; opacity: number; numbers: string[] };

/** The one chip of each record. Throws unless there is exactly one for each. */
export function getChips({
  markup,
  input,
}: Readonly<{ markup: string; input: Input }>): Chip[] {
  const words = readWords(markup);
  return input.records.map(({ id }) => {
    const ink = getInkOf({ markup, attribute: "data-record-token", value: id });
    const areas = ink.filter(({ left, right, top, bottom }) => {
      return right - left > 20 && bottom - top > 10;
    });
    const box = getUnion(ink);
    if (areas.length !== 1 || !box) {
      throw new Error(`${areas.length} chips for record "${id}"`);
    }
    const numbers = words.filter((word) => {
      return isInside(word, box);
    });
    return {
      ...box,
      id,
      opacity: areas[0].opacity,
      numbers: numbers.map(prop("label")),
    };
  });
}

const CHIP = /<rect data-record-token="[^"]*"[^>]*? x="([^"]*)" y="([^"]*)"/g;

/**
 * Where the chips are, in the order of the records. It is much faster than
 * `getChips` and enough to see what moves. Only for themes with even lines.
 */
export function getChipCorners({
  markup,
  input,
}: Readonly<{ markup: string; input: Input }>): Array<{
  left: number;
  top: number;
}> {
  const corners = [...markup.matchAll(CHIP)].map(([, left, top]) => {
    return { left: Number(left), top: Number(top) };
  });
  if (corners.length !== input.records.length) {
    throw new Error(`${corners.length} chips`);
  }
  // Chips are drawn in the order of their arrival, so look up each record.
  const ids = [...markup.matchAll(/data-record-token="([^"]*)"/g)].map(
    ([, id]) => {
      return id;
    },
  );
  return input.records.map(({ id }) => {
    return corners[ids.indexOf(id)];
  });
}

/** One day of the chart as it is painted. */
export type Column = {
  /** The bar without its outline. Its height is 0 on an empty day. */
  height: number;
  middle: number;
  /** The figures that stand over it, outside of any chip. */
  figures: Word[];
};

const RECT =
  /<rect data-bin-bar="[^"]*" x="([^"]*)" y="([^"]*)" width="([^"]*)" height="([^"]*)"/g;

/** The columns of a frame in their order, with the numbers over them. */
export function getColumns({
  markup,
  input,
}: Readonly<{ markup: string; input: Input }>): Column[] {
  const chips = getChips({ markup, input });
  const words = readWords(markup).filter((word) => {
    return (
      /^\d+$/.test(word.label) &&
      !chips.some((chip) => {
        return isInside(word, chip);
      })
    );
  });
  return [...markup.matchAll(RECT)].map(([, ...sides]) => {
    const [x, y, width, height] = sides.map(Number);
    const middle = x + width / 2;
    return {
      height,
      middle,
      figures: words.filter(({ left, right, top, bottom }) => {
        return left < middle && right > middle && bottom <= y && top > 200;
      }),
    };
  });
}

/** The figure over each column. Throws unless each one has exactly one. */
export function getDayCounts({
  markup,
  input,
}: Readonly<{ markup: string; input: Input }>): number[] {
  return getColumns({ markup, input }).map(({ figures }, index) => {
    if (figures.length !== 1) {
      throw new Error(`${figures.length} figures over day ${index + 1}`);
    }
    return Number(figures[0].label);
  });
}

/** The late records in the order in which they arrive. */
export function getLateIds(input: Input): string[] {
  return input.records
    .filter(propEq("firstSnapshot", 1))
    .map(prop("id"))
    .sort((first, second) => {
      return first < second ? -1 : 1;
    });
}

/** How many reports each day has once this many of the late ones arrived. */
export function getCountsAfter({
  input,
  numArrived,
}: Readonly<{ input: Input; numArrived: number }>): number[] {
  const arrived = getLateIds(input).slice(0, numArrived);
  return input.eventBins.map(({ id }) => {
    return input.records.filter((record) => {
      return (
        record.eventBinId === id &&
        (record.firstSnapshot === 0 || arrived.includes(record.id))
      );
    }).length;
  });
}

/** How many reports the bars of a frame hold together, 18 for each one. */
export function getBarTotal(markup: string): number {
  return [...markup.matchAll(RECT)].reduce((sum, [, , , , height]) => {
    return sum + Number(height) / 18;
  }, 0);
}

/** The frames on which the bars grow, once for each report they grow by. */
export function getLandingFrames({
  input,
  themeName,
}: Readonly<{ input: Input; themeName?: string }>): number[] {
  const totals = Array.from({ length: 180 }, (_, frame) => {
    return getBarTotal(backfillStage.draw({ frame, input, themeName }));
  });
  return totals.flatMap((total, frame) => {
    return Array(frame === 0 ? 0 : total - totals[frame - 1]).fill(frame);
  });
}

/** The middle of a box. */
export function getMiddle({ left, top, right, bottom }: Box): {
  x: number;
  y: number;
} {
  return { x: (left + right) / 2, y: (top + bottom) / 2 };
}
