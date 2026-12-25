/*
 * Draws the teaching underline study and reads its statements back from the
 * markup: how strong each part is and how much of a line is drawn. Import it
 * after the Remotion test hooks and the mark hooks.
 */
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { renderToStaticMarkup } from "react-dom/server";
import study from "../../../../storyboards/explainers/study-teaching-underline.json";
import { storyboardSchema } from "../../../storyboard/schema/schema";
import { makeResolvedVideoThemeFromLibrary } from "../../../videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { makeSceneElement } from "../../ContinuityScene/__tests__/bodyTransitionStudies.fixtures";
import { ContinuityThemePlans } from "../../ContinuityThemePlans/ContinuityThemePlans";
import type {
  ResolvedVideoTheme,
  VideoThemePatch,
  VideoThemeSource,
} from "../../../videoTheme/videoTheme.types";
import type {
  ContinuityBeat,
  ContinuityPlan,
} from "../../continuitySchema/continuitySchema";

/** What a statement says and how it is set. */
export type ThesisContent = Extract<
  ContinuityBeat["content"],
  { kind: "thesis" }
>;
/** The study in one theme, the way the players and the export draw it. */
export type ThesisScene = Readonly<{
  plan: ContinuityPlan;
  theme: ResolvedVideoTheme;
  source: VideoThemeSource;
}>;
/** The settings a line under a row is drawn with. */
export type MarkSettings = Readonly<{
  progress: number;
  disabled?: boolean;
  color: string;
  strokeWidth: number;
  roughness: number;
  seed: number;
  maxRandomnessOffset?: number;
  iterations?: number;
  padding?: Readonly<{ top?: number }>;
}>;
/** The themes a producer ships. */
export const BUILT_IN_THEME_IDS = [
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
] as const;
const PARSER = new new JSDOM().window.DOMParser();

type SceneOptions = {
  themeId?: string;
  patches?: readonly VideoThemePatch[];
  /** Fields of both statements, over the study's own. */
  content?: Partial<ThesisContent>;
  /** Fields of both beats, such as a longer title. */
  beat?: Partial<Pick<ContinuityBeat, "title" | "subtitle">>;
  annotations?: boolean;
};

/** Parses the study with a variant's changes, then fits it to a theme. */
export function makeThesisScene({
  themeId = "classic",
  patches = [],
  content = {},
  beat = {},
  annotations = true,
}: Readonly<SceneOptions> = {}): ThesisScene {
  const source: VideoThemeSource = {
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
    scope: { patches, overrideIds: [study.id] },
  };
  const theme = makeResolvedVideoThemeFromLibrary(source);
  const [shot] = structuredClone(study.shots);
  const changed = {
    ...structuredClone(study),
    shots: [
      {
        ...shot,
        props: {
          ...shot.props,
          annotations,
          beats: shot.props.beats.map((authored) => {
            return {
              ...authored,
              ...beat,
              content: { ...authored.content, ...content },
            };
          }),
        },
      },
    ],
  };
  const themed = storyboardSchema.parse(
    ContinuityThemePlans.fromVideoTheme({
      plan: storyboardSchema.parse(changed),
      theme,
    }),
  );
  const [themedShot] = themed.shots;
  assert.ok(themedShot.scene === "continuity");
  return { plan: themedShot.props, theme, source };
}

/** The study's whole frame, as markup. */
export function drawThesisMarkup({
  scene,
  frame,
}: Readonly<{ scene: ThesisScene; frame: number }>): string {
  return renderToStaticMarkup(makeSceneElement({ scene, frame }));
}

/** A number an element's own style sets, such as its opacity. */
export function getStyleNumber({
  element,
  name,
}: Readonly<{ element: Element | null; name: string }>): number | undefined {
  const style = element?.getAttribute("style") ?? "";
  const value = new RegExp(`(?:^|;)${name}:\\s*(-?[\\d.]+(?:e-?\\d+)?)`).exec(
    style,
  )?.[1];
  return value === undefined ? undefined : Number(value);
}

/** How strong an element is once everything around it has faded it. */
function _getStrength(element: Element): number {
  const own =
    (getStyleNumber({ element, name: "opacity" }) ?? 1) *
    (getStyleNumber({ element, name: "--continuity-beat-ink" }) ?? 1);
  return element.parentElement
    ? own * _getStrength(element.parentElement)
    : own;
}

/** One statement on a frame: its elements and how strong each one is. */
export type DrawnStatement = Readonly<{
  root: Element;
  title: string;
  /** The strengths of its title, its lines and its takeaway. */
  strengths: number[];
  marks: MarkSettings[];
  rows: Element[];
}>;

/** The statements that are on a frame, in beat order. */
export function readStatements(markup: string): DrawnStatement[] {
  const page = PARSER.parseFromString(markup, "text/html");
  return Array.from(page.querySelectorAll("[data-continuity-beat]")).map(
    (root) => {
      const words = [
        root.querySelector("header")!,
        ...Array.from(root.querySelectorAll('[class$="ThesisLine"]')),
        root.querySelector(
          ".placedThesisTakeaway, .continuityThesisEmphasisRoot",
        )!,
      ];
      return {
        root,
        title: root.querySelector("h1")!.textContent!,
        strengths: words.map(_getStrength),
        marks: Array.from(root.querySelectorAll("[data-mark]"))
          .map((mark): MarkSettings => {
            return JSON.parse(mark.getAttribute("data-mark")!);
          })
          .filter(({ disabled }) => {
            return !disabled;
          }),
        rows: Array.from(root.querySelectorAll("[data-thesis-row]")),
      };
    },
  );
}

/**
 * The part of a statement's rows its line covers. A mark that goes over its
 * row twice has covered it halfway through.
 */
export function getCoverage({ marks, root }: DrawnStatement): number {
  const numRows = root.querySelectorAll("[data-mark]").length;
  const shares = marks.map(({ progress, iterations = 2 }) => {
    return Math.min(1, progress * iterations);
  });
  return (
    shares.reduce((total, share) => {
      return total + share;
    }, 0) / Math.max(1, numRows)
  );
}
