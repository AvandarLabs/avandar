import fs from "node:fs";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../videoTheme/VideoThemeProvider/VideoThemeProvider";
import {
  CLASSIC_VIDEO_THEME_SNAPSHOT,
  VideoThemeSnapshots,
  type VideoThemeSnapshot,
} from "../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type {
  ResolvedVideoTheme,
  VideoThemePatch,
  VideoThemeSource,
} from "../videoTheme/videoTheme.types";

/**
 * Stage role overrides `makeStageThemeSource` and `makeStageThemeSnapshot`
 * apply to Classic, such as a curated face or a tight hero line height.
 */
export type ThemeSourceOptions = {
  fontId?: "figtreeStudio" | "inter";
  letterSpacing?: number;
  captionSize?: number;
  strokeScale?: number;
  figures?: "normal" | "tabular-nums";
  heroLineHeight?: number;
};

/** Long narration sentence that exceeds the minimum 160px caption band. */
export const LONG_CUE =
  "A deliberately long narration sentence spanning multiple wrapped lines so tracking, border scaling, and font metrics push the reserved caption band above the minimum floor.";

/** Narration cue that overflows Classic width estimates but fits Figtree. */
export const NARROW_FIT_CUE =
  "Filter little items Filter little items Filter little items Filter litt";

/** Canonical 1600x840 Avandar product shot fixture. */
export const AVANDAR_SHOT = {
  /** The shot's storyboard id. */
  id: "prod",
  /** The scene that renders the shot. */
  scene: "avandar",
  /** How long the shot plays. */
  durationInFrames: 90,
  /** The transition into the shot, none here. */
  transitionInFrames: 0,
  /** The product feature and mode the shot shows. */
  props: { feature: "explorer", fromFrame: 0, mode: "full" },
};

function _buildStageTextRoles(
  options: Readonly<ThemeSourceOptions>,
): VideoThemePatch {
  const family = options.fontId ?? "figtreeStudio";
  const shared = { family };
  return {
    caption: {
      family,
      ...(options.captionSize === undefined
        ? {}
        : { size: options.captionSize }),
      ...(options.letterSpacing === undefined
        ? {}
        : { letterSpacing: options.letterSpacing }),
    },
    sceneHeading: { family, lineHeight: 1.25 },
    sceneBody: shared,
    cardTitle: shared,
    figure: {
      family,
      ...(options.figures === undefined
        ? {}
        : { fontVariantNumeric: options.figures }),
    },
    heroFigure: { family, lineHeight: options.heroLineHeight ?? 1.25 },
    windowHeadline: shared,
    barLabel: shared,
    wordmark: shared,
  };
}

function _buildStagePatch(
  options: Readonly<ThemeSourceOptions>,
): VideoThemePatch {
  const stroke =
    options.strokeScale === undefined
      ? {}
      : { stroke: { scale: options.strokeScale } };
  return {
    other: {
      video: {
        semantic: {
          ...stroke,
          text: { stage: _buildStageTextRoles(options) },
        },
      },
    },
  };
}

/** Builds a curated `VideoThemeSource` patched with stage roles. */
export function makeStageThemeSource(
  options: Readonly<ThemeSourceOptions> = {},
): VideoThemeSource {
  return {
    ...DEFAULT_VIDEO_THEME_SOURCE,
    scope: { overrideIds: [], patches: [_buildStagePatch(options)] },
  };
}

/**
 * Builds a Classic `VideoThemeSnapshot` carrying the same stage role patch as
 * `makeStageThemeSource`, so a text fit report test and a scene render see
 * one theme: pass the snapshot to `getStoryboardTextFitReport` and the source
 * to `renderThemedElement`.
 */
export function makeStageThemeSnapshot(
  options: Readonly<ThemeSourceOptions> = {},
): VideoThemeSnapshot {
  return VideoThemeSnapshots.addPatches({
    snapshot: CLASSIC_VIDEO_THEME_SNAPSHOT,
    patches: [_buildStagePatch(options)],
  });
}

/** Builds a resolved `ResolvedVideoTheme` from a test theme source. */
export function makeThemeFromSource(
  source: VideoThemeSource,
): ResolvedVideoTheme {
  return makeResolvedVideoThemeFromSource(source);
}

/** Builds a minimal valid storyboard plan object for caption and shot tests. */
export function makeStoryboardPlanFixture(
  overrides: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  return {
    version: 1,
    id: "themed-caption-check",
    title: "Themed caption check",
    description: "Exercises themed caption band and safe-area lockstep.",
    sourceNotes: ["Synthetic test fixture"],
    purpose: "standalone",
    fps: 30,
    width: 1600,
    height: 1000,
    delivery: { width: 1600, height: 1000 },
    shots: [
      {
        id: "shot-1",
        scene: "typography",
        durationInFrames: 90,
        transitionInFrames: 0,
        props: { lines: ["Hello world"] },
      },
    ],
    narration: [
      {
        id: "c1",
        shotId: "shot-1",
        startFrame: 0,
        endFrame: 30,
        text: "Short.",
      },
      {
        id: "c2",
        shotId: "shot-1",
        startFrame: 30,
        endFrame: 90,
        text: LONG_CUE,
      },
    ],
    captions: true,
    ...overrides,
  };
}

type ContinuityCueBase = {
  id: string;
  shotId: string;
  beatId: string;
  startFrame: number;
  endFrame: number;
};

/** Loads the continuity explainer storyboard fixture and its first beat cue. */
export function loadContinuityStoryboardFixture(): {
  rawPlan: Record<string, unknown>;
  cueBase: ContinuityCueBase;
} {
  const rawPlan = JSON.parse(
    fs.readFileSync(
      new URL(
        "../../storyboards/explainers/study-shared-object-handoff.json",
        import.meta.url,
      ),
      "utf8",
    ),
  ) as {
    shots: Array<{ id: string; props: { beats: Array<{ id: string }> } }>;
  };
  const shot = rawPlan.shots[0];
  return {
    rawPlan,
    cueBase: {
      id: "c1",
      shotId: shot.id,
      beatId: shot.props.beats[0].id,
      startFrame: 0,
      endFrame: 30,
    },
  };
}

/** Builds one TiltedWindow pair column fixture for race counter tests. */
export function makeRaceColumnFixture({
  label,
  to,
}: Readonly<{
  label: string;
  to: number;
}>): {
  label: string;
  window: { kind: "image"; src: string };
  counter: { from: number; to: number; startFrame: number; endFrame: number };
  stat: string;
} {
  return {
    label,
    window: { kind: "image", src: "media/a.png" },
    counter: { from: 0, to, startFrame: 0, endFrame: 30 },
    stat: `${to}ms`,
  };
}

/** Renders a scene element inside a `VideoThemeProvider` to static HTML. */
export function renderThemedElement({
  source,
  children,
}: Readonly<{
  source: VideoThemeSource;
  children: ReactNode;
}>): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, { source, children }),
  );
}

/**
 * Reads the pixel `font-size` of the element whose text starts with
 * `counterText` in rendered markup, for race counter tests that check the
 * size a counter is drawn at. Undefined when no element shows that text.
 */
export function getCounterFontSizeFromMarkup({
  markup,
  counterText,
}: Readonly<{ markup: string; counterText: string }>): number | undefined {
  const escapedText = counterText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`font-size:([\\d.]+)px[^>]*>${escapedText}`).exec(
    markup,
  );
  return match ? Number(match[1]) : undefined;
}
