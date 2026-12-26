import { useMemo } from "react";
import { getOpaqueColor } from "../../../primitives/getOpaqueColor/getOpaqueColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MARKER_LINE_CAP } from "../coordinationPlan/coordinationPlan.constants";
import {
  getClearColor,
  getLeastContrast,
  getQuietColor,
} from "./clearColorHelpers";

/** The colors that belong to one place, wherever it is named. */
type PlaceLook = {
  /** Its outline, its connector and the ring around its letter. */
  line: string;

  /** The outline of a marker that stands at it and has nothing to do. */
  standing: string;

  /** Its letter. */
  letter: string;
};

/** Every color and line weight of the table, each clear of its ground. */
export type CoordinationLook = {
  /** The table and every face on it. Nothing shows through. */
  surface: string;

  /** Numbers on markers. */
  ink: string;

  /** The marker in the air. It stands out more than anything around it. */
  carried: string;

  /** Outlines that belong to no place: the table and the request cards. */
  neutral: string;

  /** The sign in the row of the team whose marker is in the air. */
  sign: string;
  representative: string;
  handler: string;

  /** One look for each place, in authored order. */
  places: readonly PlaceLook[];
  lines: Readonly<{
    table: number;
    thin: number;
    connector: number;
    marker: number;
    carried: number;
    arm: number;
    rod: number;
    lit: number;
  }>;
};

/** What stands out enough, as WCAG 2 contrast ratios. */
const LEAST_CONTRAST = { edge: 1.6, shape: 3, text: 4.5 } as const;

/** How many times more contrast the marker in the air has than others. */
const LEAD = 1.25;

/** The heaviest a line gets before it runs into what stands next to it. */
const LINE_CAPS = { rod: 2.5, thin: 2, arm: 4, table: 4 } as const;

type Tokens = ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
type Colors = Omit<CoordinationLook, "lines">;

/** Makes sure that a color of the theme can be seen on its grounds. */
type GetClear = (
  options: Readonly<{
    own: string;
    least: number;
    grounds: readonly string[];
  }>,
) => string;

type PlaceLookOptions = {
  /** The color the theme has for the place. */
  own: string;
  surface: string;
  stage: string;

  /** The most contrast a marker has while another one is in the air. */
  most: number;
  getClear: GetClear;
};

/** Picks the colors that belong to one place. */
function _getPlaceLook({
  own,
  surface,
  stage,
  most,
  getClear,
}: Readonly<PlaceLookOptions>): PlaceLook {
  const { shape, text } = LEAST_CONTRAST;
  return {
    line: getClear({ own, least: shape, grounds: [surface, stage] }),
    standing: getQuietColor({
      color: getClear({ own, least: shape, grounds: [surface] }),
      ground: surface,
      most,
    }),
    letter: getClear({ own, least: text, grounds: [surface] }),
  };
}

/** Picks the colors of the theme, and mixes them where they would be lost. */
function _getColors({
  color,
  accent,
  extremes,
}: Readonly<{
  color: Tokens["color"];
  accent: string;

  /** Black and white, for a theme without a readable color. */
  extremes: readonly string[];
}>): Colors {
  const stage = getOpaqueColor({ color: color.ground, behind: color.ground });
  const surface = getOpaqueColor({ color: color.surface, behind: stage });
  const getClear: GetClear = ({ own, ...options }) => {
    const goals = [color.text, ...extremes];
    return getClearColor({ ...options, color: own, goals });
  };
  const { edge, shape, text } = LEAST_CONTRAST;
  const both = [surface, stage];
  const ink = getClear({ own: color.text, least: text, grounds: [surface] });
  const most = getLeastContrast({ color: ink, grounds: [surface] }) / LEAD;
  const sign = getClear({
    own: color.textMuted,
    least: shape,
    grounds: [stage],
  });
  const { 2: second, 3: third } = color.categorical;
  return {
    surface,
    ink,
    carried: ink,
    neutral: getClear({ own: color.line, least: edge, grounds: both }),
    sign: getQuietColor({ color: sign, ground: stage, most }),
    representative: getClear({
      own: color.highlight,
      least: shape,
      grounds: both,
    }),
    handler: getClear({ own: accent, least: shape, grounds: both }),
    places: [accent, second, third, color.text].map((own) => {
      return _getPlaceLook({ own, surface, stage, most, getClear });
    }),
  };
}

/**
 * Resolves how the whole table looks under the theme. A theme's colors stay as
 * they are where they can be seen, and its lines are as heavy as it says where
 * that leaves room.
 */
export function useCoordinationLook(accent: string): CoordinationLook {
  const { color, stroke } = GraphicThemeHooks.useGraphicTokens();
  const { black, white } = GraphicThemeHooks.useGraphicTheme().mantine;
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const colors = useMemo(() => {
    return _getColors({ color, accent, extremes: [black, white] });
  }, [color, accent, black, white]);
  const getWeight = ({
    weight,
    cap,
  }: Readonly<Record<"weight" | "cap", number>>): number => {
    return Math.min(scales.stroke(weight), cap);
  };
  return {
    ...colors,
    lines: {
      table: getWeight({ weight: stroke.emphasis, cap: LINE_CAPS.table }),
      thin: getWeight({ weight: stroke.hairline, cap: LINE_CAPS.thin }),
      connector: getWeight({ weight: stroke.hairline, cap: LINE_CAPS.thin }),
      marker: getWeight({ weight: stroke.default, cap: MARKER_LINE_CAP }),
      carried: getWeight({ weight: stroke.emphasis, cap: MARKER_LINE_CAP }),
      arm: getWeight({ weight: stroke.emphasis, cap: LINE_CAPS.arm }),
      rod: getWeight({ weight: stroke.outline, cap: LINE_CAPS.rod }),
      lit: getWeight({ weight: stroke.emphasis, cap: MARKER_LINE_CAP }),
    },
  };
}
