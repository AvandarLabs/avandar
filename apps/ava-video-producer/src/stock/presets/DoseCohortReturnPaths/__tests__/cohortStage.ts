import assert from "node:assert/strict";
import { prop } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  getPaintThemesFromStage,
  getTimingThemesFromStage,
} from "../../FeedbackRefinement/__tests__/getDistinctThemes";
import { makeTrackingThemes } from "../../FeedbackRefinement/__tests__/makeTrackingThemes";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  getPaintedInkFromMarkup,
  getUnion,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { makePresetStage } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { DoseCohortReturnPaths } from "../DoseCohortReturnPaths";
import { DEFAULT_INPUT, fixtures } from "../DoseCohortReturnPaths.fixtures";
import { inputSchema, type Input } from "../DoseCohortReturnPaths.schema";

/** Draws the preset under every theme the cohort tests use. */
export const cohortStage = makePresetStage<Input>({
  presetId: "dose-cohort-return-paths",
  Preset: DoseCohortReturnPaths,
  inputSchema,
  themes: makeTrackingThemes(),
});

/** One theme for every way a theme can time the visits. */
export const TIMING_THEMES = getTimingThemesFromStage(cohortStage);
const PAINT_THEMES = getPaintThemesFromStage(cohortStage);
const ARIAL_THEMES = PAINT_THEMES.filter((themeName) => {
  const { semantic } = cohortStage.getTheme(themeName);
  return semantic.text.graphic.data.fontId === "arial";
});

/** The paint themes whose fonts have every letter of an input. */
export function getPaintThemesForInput({
  sceneLabel,
}: Readonly<Input>): string[] {
  return /^[\x20-\x7e]*$/.test(sceneLabel) ? PAINT_THEMES : ARIAL_THEMES;
}

const [, , dense, changed, toggles] = fixtures.map(prop("input"));

/** The shipped cohort with another state in one cell. */
function _changeRecord({
  personId,
  visitId,
  state,
}: Readonly<{
  personId: string;
  visitId: string;
  state: Input["participants"][number]["records"][number]["state"];
}>): Input {
  return {
    ...DEFAULT_INPUT,
    participants: DEFAULT_INPUT.participants.map((person) => {
      return person.id === personId
        ? {
            ...person,
            records: person.records.map((record) => {
              return record.visitId === visitId ? { ...record, state } : record;
            }),
          }
        : person;
    }),
  };
}

/** Shipped and derived cohorts by what each one is for. */
export const COHORT_INPUTS = {
  default: DEFAULT_INPUT,
  dense,
  changed,
  unknownWithoutFractions: toggles,
  newlyDue: _changeRecord({ personId: "e", visitId: "v3", state: "recorded" }),
  twoVisits: {
    ...DEFAULT_INPUT,
    visits: DEFAULT_INPUT.visits.slice(0, 2),
    participants: DEFAULT_INPUT.participants.map((person) => {
      return { ...person, records: person.records.slice(0, 2) };
    }),
  },
} satisfies Record<string, Input>;

/** The first and last frame of each column, by the number of visits. */
const WINDOWS: Record<number, Array<{ start: number; end: number }>> = {
  2: [
    { start: 30, end: 53 },
    { start: 54, end: 81 },
  ],
  3: [
    { start: 30, end: 53 },
    { start: 54, end: 81 },
    { start: 82, end: 113 },
  ],
  4: [
    { start: 30, end: 51 },
    { start: 52, end: 73 },
    { start: 74, end: 95 },
    { start: 96, end: 117 },
  ],
};

/** The window of every visit of an input, in visit order. */
export function getWindowsFromInput({
  visits,
}: Readonly<Input>): Array<{ start: number; end: number }> {
  return WINDOWS[visits.length];
}

/** The center of a visit's column. */
export function getColumnCenter(visitIndex: number): number {
  return 380 + visitIndex * 155;
}

/** Where each person stands on a frame, by id. */
export function getPeopleFromMarkup(
  markup: string,
): Array<{ id: string; x: number; y: number }> {
  return [
    ...markup.matchAll(
      /data-cohort-person="([^"]*)" transform="translate\(([^ ]+) ([^)]+)\)"/g,
    ),
  ].map(([, id, x, y]) => {
    return { id, x: Number(x), y: Number(y) };
  });
}

/** What a frame says: who is where, what is marked, and what is counted. */
export type Look = {
  people: ReturnType<typeof getPeopleFromMarkup>;
  /** The cells whose outcome is shown, as "person visit". */
  cells: string[];
  numFractions: number;
};

const LOOKS = new Map<string, Look>();

/** Reads one frame, and draws it only the first time it is asked for. */
export function getLook({
  frame,
  name,
  themeName = "classic",
}: Readonly<{
  frame: number;
  name: keyof typeof COHORT_INPUTS;
  themeName?: string;
}>): Look {
  const key = `${name} ${themeName} ${frame}`;
  const known = LOOKS.get(key);
  if (known) {
    return known;
  }
  const input = COHORT_INPUTS[name];
  // A mask holds a mark too, but paints none.
  const markup = cohortStage
    .draw({ frame, input, themeName })
    .replaceAll(/<mask.*?<\/mask>/g, "");
  const records = markup.split("<g data-record-person=").slice(1);
  const look = {
    people: getPeopleFromMarkup(markup),
    cells: records
      .filter((record) => {
        // Only the mark of an outcome is moved into its place.
        return record
          .split("data-cohort-person")[0]
          .includes('<g transform="translate(');
      })
      .map((record) => {
        const [, personId, visitId] =
          /^"([^"]*)" data-record-visit="([^"]*)"/.exec(record) ?? [];
        return `${personId} ${visitId}`;
      }),
    numFractions: [...markup.matchAll(/data-fraction="/g)].length,
  };
  LOOKS.set(key, look);
  return look;
}

/** The inks of each cell, in paint order. */
function _getInksByCell(
  inks: readonly Ink[],
): Array<{ key: [string, string]; items: Ink[] }> {
  const names = new Set(
    inks.map(({ data }) => {
      return JSON.stringify([
        data["data-record-person"],
        data["data-record-visit"],
      ]);
    }),
  );
  return [...names].map((name) => {
    const key = JSON.parse(name) as [string, string];
    return {
      key,
      items: inks.filter(({ data }) => {
        return (
          data["data-record-person"] === key[0] &&
          data["data-record-visit"] === key[1]
        );
      }),
    };
  });
}

/** The painted box of every shown outcome. */
export function getCellMarksFromMarkup(
  markup: string,
): Array<Box & { personId: string; visitId: string }> {
  const inks = getPaintedInkFromMarkup(markup).filter(({ data, opacity }) => {
    return (
      data["data-record-person"] !== undefined &&
      data["data-visit-arch"] === undefined &&
      opacity > 0
    );
  });
  const cells = _getInksByCell(inks);
  return cells.map(({ key, items }) => {
    const [personId, visitId] = key;
    const box = getUnion(items);
    assert.ok(box);
    return { ...box, personId, visitId };
  });
}

/** The words of a frame with the box their letters stay within. */
export function getLettersFromMarkup(
  markup: string,
): Array<Box & { label: string }> {
  return getDrawnStockPaintFromMarkup(markup).texts.map((text) => {
    const { left, top, right, bottom } = getLetterBoxFromDrawnText(text);
    return { left, top, right, bottom, label: text.label };
  });
}

/** The visits whose fraction is shown, in visit order. */
export function getFractionsFromMarkup(markup: string): string[] {
  return getLettersFromMarkup(markup)
    .map(prop("label"))
    .filter((label) => {
      return /^\d\/\d$/.test(label);
    });
}
