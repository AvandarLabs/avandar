import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  makeMarkedStage,
  type Shot,
} from "../../GrievanceRemedyRetest/__tests__/makeMarkedStage";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import { DocumentRegionDriftCheck } from "../DocumentRegionDriftCheck";
import { DEFAULT_INPUT, fixtures } from "../DocumentRegionDriftCheck.fixtures";
import { inputSchema, type Input } from "../DocumentRegionDriftCheck.schema";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

/** Draws the preset and finds its parts under every theme its tests use. */
export const driftStage = makeMarkedStage<Input>({
  presetId: "document-region-drift-check",
  Preset: DocumentRegionDriftCheck,
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  typeSteps: ["3xs", "xs", "md", "xl"],
});

function _getFixture(id: string): Input {
  return fixtures.find(propEq("id", id))!.input;
}

const { saved, current } = DEFAULT_INPUT;

/** Inputs by what differs and by how large the region is. */
export const DRIFT_INPUTS = {
  /** The same header, another fingerprint. */
  default: DEFAULT_INPUT,
  /** Both equal, both headers empty, a region without a visible extent. */
  minimum: {
    ..._getFixture("minimum"),
    // The tests that read paths take no numbers with exponents. The fixture's
    // own, far smaller region is drawn in the preset's main test.
    saved: { ..._getFixture("minimum").saved, box: [50, 50, 50.001, 50.001] },
  },
  /** The whole page and the longest words. */
  dense: _getFixture("dense"),
  /** Both equal, and the detector's number is hidden. */
  changed: _getFixture("changed"),
  /** Only the header differs, by one space. */
  headerSpace: {
    ...DEFAULT_INPUT,
    saved: { ...saved, header: "Site | Items" },
    current: { ...current, header: "Site |  Items", fingerprint: "FP-A" },
  },
  /** An empty header against one space. */
  emptyHeader: {
    ...DEFAULT_INPUT,
    saved: { ...saved, header: "" },
    current: { ...current, header: " ", fingerprint: "FP-A" },
  },
  /** A region of 2 by 2 percent. */
  tinyBox: { ...DEFAULT_INPUT, saved: { ...saved, box: [60, 40, 62, 42] } },
  /** One of them right where the page number stands. */
  tinyCorner: { ...DEFAULT_INPUT, saved: { ...saved, box: [5, 86, 7, 88] } },
  /** Regions with an edge right where the page number stands. */
  edgeUnderPage: { ...DEFAULT_INPUT, saved: { ...saved, box: [0, 5, 95, 88] } },
  edgeBesidePage: {
    ...DEFAULT_INPUT,
    saved: { ...saved, box: [8, 4, 92, 98] },
  },
} satisfies Record<string, Input>;

/** The names of the inputs. */
export const DRIFT_NAMES = Object.keys(DRIFT_INPUTS) as Array<
  keyof typeof DRIFT_INPUTS
>;

/** The inputs whose header and fingerprint are both the same. */
export const MATCHED_NAMES: readonly string[] = ["minimum", "changed"];
/** The inputs whose region is too small to be found without a line to it. */
export const TINY_NAMES: readonly string[] = [
  "minimum",
  "tinyBox",
  "tinyCorner",
];

/** Letters so far apart that the longest header has no room on one line. */
export const TOO_WIDE_THEMES: readonly string[] = [
  "widest-tracking-inter-studio",
  "inter-studio-type-40-spaced-0.24",
];

/** The themes that can paint an input. */
export function getPaintThemes(name: keyof typeof DRIFT_INPUTS): string[] {
  return driftStage.paintThemes.filter((themeName) => {
    return name !== "dense" || !TOO_WIDE_THEMES.includes(themeName);
  });
}

/** A text on one frame: how solid it is and where it is. */
export type SeenText = Box & { label: string; opacity: number };

/** Every text of a frame. */
export function getTexts(shot: Readonly<Shot<Input>>): SeenText[] {
  return getDrawnStockPaintFromMarkup(driftStage.drawShot(shot)).texts.map(
    (drawn) => {
      const { left, top, right, bottom } = getLetterBoxFromDrawnText(drawn);
      const { opacity = 1 } = drawn.lines[0] ?? {};
      return { left, top, right, bottom, opacity, label: drawn.label };
    },
  );
}

/** The strongest opacity a text is painted with, or 0 without it. */
export function getOpacity({
  text,
  ...shot
}: Readonly<Shot<Input> & Readonly<{ text: string }>>): number {
  return Math.max(
    0,
    ...getTexts(shot)
      .filter(({ label }) => {
        return label === text;
      })
      .map(({ opacity }) => {
        return opacity;
      }),
  );
}

/** The exact page or region of a side, without its line. */
export function getPlace({
  part,
  side,
  ...shot
}: Readonly<
  Shot<Input> &
    Readonly<{
      part: "data-page-outline" | "data-saved-region";
      side: "saved" | "current";
    }>
>): Box {
  const { left, top, right, bottom } = driftStage.getMarkedInk({
    ...shot,
    name: part,
    value: side,
  })[0];
  return { left, top, right, bottom };
}
